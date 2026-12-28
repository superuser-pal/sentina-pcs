#!/bin/bash
set -u

here="$(cd "$(dirname "$0")" && pwd)"
root="$HOME/Library/Application Support/ultimate-brain-trial"
brain="$HOME/Brain"
report="$HOME/install-trial"
usage="Usage: trial-macos.sh [--root <folder for the tools>] [--brain <empty folder>] [--report <folder for the results>] [--add-to-path]"
add_to_path=no
while [ $# -gt 0 ]; do
  case "$1" in
    --root) root="$2"; shift 2 ;;
    --brain) brain="$2"; shift 2 ;;
    --report) report="$2"; shift 2 ;;
    --add-to-path) add_to_path=yes; shift ;;
    *) echo "$usage" >&2; exit 2 ;;
  esac
done

if [ "$add_to_path" = yes ]; then
  for profile in "$HOME/.zprofile" "$HOME/.zshrc"; do
    grep -qF "$root/bin" "$profile" 2>/dev/null || printf '\nexport PATH="%s/bin:$PATH"\n' "$root" >> "$profile"
  done
  echo "Added to .zprofile and .zshrc: $root/bin"
  exit 0
fi

case "$(uname -m)" in
  arm64) system=macos-arm64 ;;
  x86_64) system=macos-x64 ;;
  *) echo "Unknown chip: $(uname -m)" >&2; exit 2 ;;
esac

if [ -e "$root" ]; then echo "The tools folder is already there: $root" >&2; exit 2; fi
mkdir -p "$root/bin" "$root/downloads" "$report"
root="$(cd "$root" && pwd -P)"
report="$(cd "$report" && pwd -P)"
results="$report/results.tsv"
log="$report/log.txt"
printf 'step\tseconds\tresult\tseen\n' > "$results"
: > "$log"
export PATH="$root/bin:/usr/bin:/bin:/usr/sbin:/sbin"

clock() { perl -MTime::HiRes=time -e 'printf "%.2f", time'; }
since() { perl -e 'printf "%.1f", $ARGV[1] - $ARGV[0]' "$1" "$(clock)"; }
started="$(clock)"

step() {
  local name="$1" begun output code
  shift
  begun="$(clock)"
  output="$("$@" 2>&1)"
  code=$?
  printf '\n## %s (exit %s)\n$ %s\n%s\n' "$name" "$code" "$*" "$output" >> "$log"
  local word=pass
  [ "$code" -eq 0 ] || { word=fail; failed=1; }
  printf '%s\t%s\t%s\t%s\n' "$name" "$(since "$begun")" "$word" "$(printf '%s' "$output" | tail -1 | tr '\t' ' ' | cut -c1-160)" | tee -a "$results"
  return "$code"
}

seen() {
  printf '%s\t\tseen\t%s\n' "$1" "$2" | tee -a "$results"
}

pin() { awk -F '\t' -v tool="$1" -v chip="$system" -v field="$2" '$1 == tool && $2 == chip { print $field }' "$here/pins.tsv"; }

download() {
  local file="$root/downloads/$1" wanted got
  curl --fail --silent --show-error --location --retry 2 --output "$file" "$(pin "$1" 4)" || return 1
  wanted="$(pin "$1" 5)"
  got="$(shasum -a 256 "$file" | cut -d ' ' -f 1)"
  if [ "$got" != "$wanted" ]; then echo "wrong hash: $got"; rm -f "$file"; return 1; fi
  echo "$(stat -f %z "$file") bytes, hash checked"
}

unpack_node() { mkdir "$root/node" && tar -xzf "$root/downloads/node" -C "$root/node" --strip-components 1; }
unpack_git() { mkdir "$root/git" && tar -xzf "$root/downloads/git" -C "$root/git"; }
unpack_gh() { mkdir "$root/gh" && tar -xf "$root/downloads/gh" -C "$root/gh" --strip-components 1; }
unpack_python() { mkdir "$root/python" && tar -xzf "$root/downloads/python" -C "$root/python" --strip-components 1; }

launchers() {
  ln -s "$root/node/bin/node" "$root/bin/node" &&
  ln -s "$root/node/bin/npm" "$root/bin/npm" &&
  ln -s "$root/gh/bin/gh" "$root/bin/gh" &&
  ln -s "$root/markitdown/bin/markitdown" "$root/bin/markitdown" || return 1
  cat > "$root/bin/git" <<'GIT'
#!/bin/sh
tools="$(cd "$(dirname "$0")/.." && pwd -P)"
export GIT_EXEC_PATH="$tools/git/libexec/git-core"
export GIT_TEMPLATE_DIR="$tools/git/share/git-core/templates"
export GIT_CONFIG_SYSTEM="$tools/git/etc/gitconfig"
exec "$tools/git/bin/git" "$@"
GIT
  cat > "$root/bin/brain" <<'BRAIN'
#!/bin/sh
tools="$(cd "$(dirname "$0")/.." && pwd -P)"
export PATH="$tools/bin:$PATH"
exec "$tools/node/bin/node" "$tools/cli/lib/node_modules/ultimate-brain/bin/brain.js" "$@"
BRAIN
  chmod +x "$root/bin/git" "$root/bin/brain"
}

install_markitdown() {
  "$root/python/bin/python3" -m venv "$root/markitdown" &&
  "$root/markitdown/bin/python" -m pip install --isolated --disable-pip-version-check --no-deps --only-binary :all: --require-hashes --no-cache-dir -r "$here/locks/markitdown-$system.txt"
}

install_brain() {
  cp "$root/downloads/brain" "$root/downloads/brain.tgz" &&
  npm install --global --prefix "$root/cli" --cache "$root/npm-cache" --no-audit --no-fund --no-update-notifier "$root/downloads/brain.tgz"
}

converts() {
  local text
  text="$(markitdown "$1")" || return 1
  case "$text" in
    *"14 May 2027"*"1,250 euros"*) printf '%s\n' "$text" | grep 'Harbour' | tail -1 ;;
    *) printf '%s\n' "$text"; return 1 ;;
  esac
}

commits() {
  mkdir "$root/scratch" && cd "$root/scratch" && git init -q . && echo one > note.md && git add note.md && git commit -q -m "one" && git log --oneline
}

makes_brain() {
  mkdir -p "$brain" && brain init "$brain" && git -C "$brain" log --oneline
}

by_full_path() {
  env -i HOME="$HOME" PATH=/usr/bin:/bin "$root/bin/brain" status --brain "$brain"
}

export GIT_AUTHOR_NAME="Trial Person" GIT_AUTHOR_EMAIL="trial@brain.example"
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
failed=0

seen system "$system, macOS $(sw_vers -productVersion) ($(sw_vers -buildVersion))"
seen administrator "$(id -Gn | tr ' ' '\n' | grep -qx admin && echo yes || echo no)"
seen command-line-tools "$(/usr/bin/xcode-select -p 2>/dev/null || echo none)"
seen path-given "$(env | grep -c '^PATH=') PATH, shell ${SHELL:-none}"
seen sandboxed "$(touch "$HOME/.trial-write" 2>/dev/null && rm "$HOME/.trial-write" && echo "home can be written" || echo "home can't be written")"
seen disk-before "$(df -k "$root" | awk 'NR == 2 { print $4 }') KB free"

for tool in node git gh python brain; do step "download $tool" download "$tool"; done
for tool in node git gh python; do step "unpack $tool" "unpack_$tool"; done
step "launchers" launchers
step "install brain" install_brain
step "brain --version" brain --version
seen "time to brain --version" "$(since "$started") seconds"
step "install markitdown" install_markitdown
step "node --version" node --version
step "git --version" git --version
step "gh --version" gh --version
step "python --version" "$root/python/bin/python3" --version
step "markitdown --version" markitdown --version
step "git commits" commits
step "git reads GitHub over https" git ls-remote --heads https://github.com/cli/cli.git trunk
step "samples" "$root/markitdown/bin/python" "$here/make-samples.py" "$root/samples"
for kind in pdf docx pptx xlsx; do step "markitdown reads $kind" converts "$root/samples/sample.$kind"; done
step "brain init" makes_brain
step "brain by its full path, empty environment" by_full_path

seen "installed size" "$(du -sk "$root" | awk '{ printf "%d MB", $1 / 1024 }'), downloads included"
seen "marked as downloaded" "$(find "$root" -xattrname com.apple.quarantine 2>/dev/null | wc -l | tr -d ' ') files"
seen "total time" "$(since "$started") seconds"
echo "Results: $results"
exit "$failed"
