#!/bin/bash
set -u

@DATA@

MB_NEEDED=1200
OLDEST_MACOS=13.5
TOOLS="node git gh python markitdown brain"
STEPS=8
PLACEHOLDER_EMAIL=you@brain.example
FAKE_KEY="AKIA""QZXW7TEST""KEY2345"
USAGE="Usage: install-macos.sh --brain <folder> | --tools-only | --update [version] | --uninstall   [--from <github|owner/name>] [--fallback <git|node|gh|python>] [--language <en|es>]"

NAME="@NAME@"
root="$HOME/Library/Application Support/$NAME"
state="$root/state"
bin="$root/bin"
downloads="$root/downloads"
log="$root/install.log"
outside="${UB_INSTALL_OUTSIDE:-}"
path_line="if [ -r \"\$HOME/Library/Application Support/$NAME/path.sh\" ]; then . \"\$HOME/Library/Application Support/$NAME/path.sh\"; fi"
given_path="$PATH"
script="$0"

usage() { echo "$USAGE" >&2; exit 2; }

say() {
  local text key value
  text="$(data "texts-$language" | awk -F '\t' -v key="$1" '$1 == key { print substr($0, length(key) + 2); exit }')"
  shift
  while [ $# -gt 1 ]; do
    key="{$1}"; value="$2"
    text="${text//"$key"/$value}"
    shift 2
  done
  printf '%s\n' "$text"
}

for_the_user() {
  printf '\n=== Show the user exactly this ===\n'
  local line
  for line in "$@"; do [ -z "$line" ] || printf '%s\n' "$line"; done
  printf '=== End ===\n'
}

for_the_agent() { printf 'For the agent: %s\n' "$1"; }

progress() {
  local what
  what="$(say step number "$1" count "$STEPS" what "$2")"
  printf '%s\n' "$what"
  printf '%s\n' "$what" > "$state/progress"
}

pin() { data pins | awk -F '\t' -v tool="$1" -v chip="$system" -v field="$2" '$1 == tool && $2 == chip { print $field }'; }

label() {
  case "$1" in
    node) echo Node ;; git) echo Git ;; gh) echo "GitHub CLI" ;; python) echo Python ;; markitdown) echo MarkItDown ;; brain) echo brain ;;
  esac
}

stamp_of() { cat "$state/$1" 2>/dev/null; }
uses_fallback() { case "$(stamp_of "$1")" in "fallback "*) return 0 ;; *) return 1 ;; esac; }

wanted_stamp() {
  case "$1" in
    markitdown) printf '%s %s' "$(data "lock-$system" | shasum -a 256 | cut -c1-64)" "$(stamp_of python)" ;;
    *) printf '%s %s' "$(pin "$1" 3)" "$(pin "$1" 5)" ;;
  esac
}

program() {
  if uses_fallback "$1"; then stamp_of "$1" | cut -c10-; return; fi
  case "$1" in
    node) echo "$root/node/bin/node" ;;
    git) echo "$root/git/bin/git" ;;
    gh) echo "$root/gh/bin/gh" ;;
    python) echo "$root/python/bin/python3" ;;
    markitdown) echo "$root/markitdown/bin/markitdown" ;;
    brain) echo "$root/cli/bin/brain.js" ;;
  esac
}

starts() {
  case "$1" in
    brain) "$(program node)" "$(program brain)" --version ;;
    *) "$(program "$1")" --version ;;
  esac >> "$log" 2>&1
}

is_done() {
  [ -e "$(program "$1")" ] || return 1
  uses_fallback "$1" && return 0
  [ "$(stamp_of "$1")" = "$(wanted_stamp "$1")" ]
}

is_newer_or_same() { [ "$(printf '%s\n%s\n' "$1" "$2" | sort -t . -k1,1n -k2,2n -k3,3n | head -1)" = "$1" ]; }

has_apple_tools() { "$outside/usr/bin/xcode-select" -p > /dev/null 2>&1; }

by_hand_address() {
  case "$1" in
    node) echo https://nodejs.org ;; git) echo https://git-scm.com/downloads ;; gh) echo https://cli.github.com ;; python) echo https://www.python.org/downloads ;;
  esac
}

tool_elsewhere() {
  local place found
  if [ "$1" = git ]; then
    has_apple_tools || return 1
    echo "$outside/usr/bin/git"
    return
  fi
  for place in "$outside/opt/homebrew/bin" "$outside/usr/local/bin" "$outside/Library/Frameworks/Python.framework/Versions/3.13/bin"; do
    case "$1" in python) found="$place/python3.13" ;; *) found="$place/$1" ;; esac
    [ -x "$found" ] || continue
    if [ "$1" = node ]; then is_newer_or_same 22.6 "$("$found" --version | tr -d v)" || continue; fi
    echo "$found"
    return
  done
  return 1
}

can_use_brew() { [ "$system" = macos-arm64 ] && [ -x "$outside/opt/homebrew/bin/brew" ]; }

again() { printf '/bin/bash "%s" %s' "$script" "$1"; }

offer_for() {
  uses_fallback "$1" && return
  case "$1" in
    git) say fallback_apple ;;
    node|gh|python) if can_use_brew; then say fallback_brew tool "$(label "$1")"; else say fallback_by_hand tool "$(label "$1")" address "$(by_hand_address "$1")"; fi ;;
  esac
}

stop_with() {
  local message="$1" tool="$2" offer=""
  [ -z "$tool" ] || offer="$(offer_for "$tool")"
  for_the_user "$message" "$offer"
  for_the_agent "to try again, run: $(again "$asked")"
  [ -z "$offer" ] || for_the_agent "only after a yes, or once the user installed it by hand, run: $(again "$asked --fallback $tool")"
  for_the_agent "details are in $log"
  exit 1
}

failed() { stop_with "$(say failed tool "$(label "$1")" why "$(say "$2")")" "$1"; }

check_failed() {
  local tool=""
  [ "$1" = check_scan ] && tool=git
  stop_with "$(say check_failed what "$(say "$1")")" "$tool"
}

hash_of() { shasum -a 256 "$1" 2>/dev/null | cut -c1-64; }

download() {
  local file="$downloads/$1" address wanted try had
  address="$(pin "$1" 4)"
  wanted="$(pin "$1" 5)"
  [ "$(hash_of "$file")" = "$wanted" ] && return 0
  rm -f "$file"
  for try in 1 2; do
    if [ "$(hash_of "$file.part")" != "$wanted" ]; then
      if [ -s "$file.part" ]; then had=yes; else had=no; fi
      if ! curl --fail --silent --show-error --location --retry 3 --connect-timeout 30 --speed-limit 1000 --speed-time 60 --continue-at - --output "$file.part" "$address" >> "$log" 2>&1; then
        [ "$had" = yes ] && [ "$try" = 1 ] && { rm -f "$file.part"; continue; }
        return 1
      fi
    fi
    if [ "$(hash_of "$file.part")" = "$wanted" ]; then mv "$file.part" "$file"; return 0; fi
    echo "wrong hash for $address: $(hash_of "$file.part"), not $wanted" >> "$log"
    rm -f "$file.part"
    [ "$had" = yes ] || return 2
  done
  return 2
}

put_in_place() {
  local tool="$1" strip="$2" folder="$1"
  [ "$tool" = brain ] && folder=cli
  rm -rf "$root/$folder.new" && mkdir -p "$root/$folder.new" && tar -xf "$downloads/$tool" -C "$root/$folder.new" --strip-components "$strip" >> "$log" 2>&1
}

swap() { rm -rf "${root:?}/$1" && mv "$root/$1.new" "$root/$1"; }

finish_piece() {
  if ! starts "$1"; then rm -f "$state/$1"; failed "$1" why_start; fi
  printf '%s' "$2" > "$state/$1"
  rm -f "$downloads/$1"
}

fetch() {
  download "$1"
  case $? in 0) ;; 2) failed "$1" why_hash ;; *) failed "$1" why_download ;; esac
}

install_archive() {
  local tool="$1" number="$2" strip=1 what
  what="$(label "$tool") $(pin "$tool" 3)"
  [ "$tool" = git ] && strip=0
  progress "$number" "$what: $(say tool_download)"
  fetch "$tool"
  progress "$number" "$what: $(say tool_unpack)"
  rm -f "$state/$tool"
  { put_in_place "$tool" "$strip" && swap "$tool"; } || failed "$tool" why_disk
  finish_piece "$tool" "$(wanted_stamp "$tool")"
}

install_markitdown() {
  local wanted
  wanted="$(wanted_stamp markitdown)"
  progress 5 "MarkItDown: $(say tool_packages)"
  rm -f "$state/markitdown"
  rm -rf "$root/markitdown"
  data "lock-$system" > "$downloads/markitdown.txt"
  "$(program python)" -m venv "$root/markitdown" >> "$log" 2>&1 || failed markitdown why_disk
  "$root/markitdown/bin/python" -m pip install --isolated --disable-pip-version-check --no-deps --only-binary :all: --require-hashes --cache-dir "$downloads/pip" -r "$downloads/markitdown.txt" >> "$log" 2>&1 || {
    grep -q 'DO NOT MATCH THE HASHES' "$log" && failed markitdown why_hash
    failed markitdown why_packages
  }
  finish_piece markitdown "$wanted"
  rm -rf "$downloads/pip" "$downloads/markitdown.txt"
}

npm_in() {
  local folder="$1" npm
  npm="$(dirname "$(program node)")"
  shift
  (cd "$folder" && PATH="$npm:$PATH" npm_config_userconfig=/dev/null "$npm/npm" "$@" --cache "$downloads/npm" --no-audit --no-fund --no-update-notifier) >> "$log" 2>&1
}

finish_brain() {
  rm -f "$state/brain"
  put_in_place brain 1 || failed brain why_disk
  npm_in "$root/cli.new" "$1" --omit=dev --ignore-scripts || {
    grep -q EINTEGRITY "$log" && failed brain why_hash
    failed brain why_packages
  }
  swap cli || failed brain why_disk
  finish_piece brain "$2"
  rm -rf "$downloads/npm"
}

install_brain() {
  progress 6 "brain $(pin brain 3): $(say tool_download)"
  fetch brain
  finish_brain ci "$(wanted_stamp brain)"
}

install_older_brain() {
  mkdir -p "$state" || exit 1
  take_turn
  rm -rf "$downloads"
  mkdir -p "$downloads" || exit 1
  : > "$log"
  npm_in "$downloads" pack "$(data before | cut -f 2)@$version" && mv "$downloads"/*.tgz "$downloads/brain" || failed brain why_download
  finish_brain install "$version"
  rm -rf "$downloads"
  for_the_user "$(say older version "$version")"
}

use_fallback() {
  local tool="$1" found
  if ! found="$(tool_elsewhere "$tool")"; then
    if [ "$tool" = git ]; then
      "$outside/usr/bin/xcode-select" --install >> "$log" 2>&1
      for_the_user "$(say fallback_apple_open)"
      for_the_agent "when the user says so, run: $(again "$asked --fallback git")"
      exit 3
    fi
    can_use_brew || failed "$tool" why_download
    case "$tool" in python) found=python@3.13 ;; *) found="$tool" ;; esac
    "$outside/opt/homebrew/bin/brew" install "$found" >> "$log" 2>&1
    found="$(tool_elsewhere "$tool")" || failed "$tool" why_download
  fi
  printf 'fallback %s' "$found" > "$state/$tool"
  starts "$tool" || { rm -f "$state/$tool"; failed "$tool" why_start; }
}

write_if_new() {
  local text
  text="$(cat; printf x)"
  if [ "$(cat "$1" 2>/dev/null; printf x)" != "$text" ]; then
    printf '%s' "${text%x}" > "$1.new" && chmod "$2" "$1.new" && mv "$1.new" "$1"
  fi
}

launcher() {
  local tool="$1" name="$1"
  [ "$tool" = python ] && name=python3
  {
    printf '#!/bin/sh\nbin="$(cd "$(dirname "$0")" && pwd -P)"\nexport PATH="$bin:$PATH"\n'
    if [ "$tool" = git ] && ! uses_fallback git; then
      printf 'export GIT_EXEC_PATH="$bin/../git/libexec/git-core"\nexport GIT_TEMPLATE_DIR="$bin/../git/share/git-core/templates"\nexport GIT_CONFIG_SYSTEM="$bin/../git/etc/gitconfig"\n'
    fi
    if [ "$tool" = brain ]; then
      printf 'export BRAIN_INSTALL_SCRIPT="%s/install.sh"\nexec "%s" "%s" "$@"\n' "$root" "$(program node)" "$(program brain)"
    else
      printf 'exec "%s" "$@"\n' "$(program "$tool")"
    fi
  } | write_if_new "$bin/$name" 755
}

path_script() {
  write_if_new "$root/path.sh" 644 <<'PATHS'
ours="$HOME/Library/Application Support/@NAME@/bin"
case ":$PATH:" in
  *":$ours:"*) ;;
  *":/usr/bin:"*)
    if /usr/bin/xcode-select -p > /dev/null 2>&1; then PATH="$PATH:$ours"
    else
      before=":$PATH:"
      PATH="${before%%:/usr/bin:*}:$ours:/usr/bin:${before#*:/usr/bin:}"
      PATH="${PATH#:}"
      PATH="${PATH%:}"
      unset before
    fi ;;
  *) PATH="$PATH:$ours" ;;
esac
unset ours
export PATH
PATHS
}

add_path_lines() {
  local file added=""
  path_script
  for file in .zprofile .zshrc; do
    LC_ALL=C grep -aqxF "$path_line" "$HOME/$file" 2>/dev/null && continue
    [ -e "$HOME/$file" ] || printf '%s\n' "$file" >> "$state/made-files"
    if [ -s "$HOME/$file" ] && [ "$(tail -c 1 "$HOME/$file" | wc -l)" -eq 0 ]; then printf '\n' >> "$HOME/$file"; fi
    if printf '%s\n' "$path_line" >> "$HOME/$file"; then added="$added${added:+, }$file"; fi
  done
  [ -z "$added" ] || say path_added files "$added"
}

remove_path_lines() {
  local file
  for file in .zprofile .zshrc; do
    LC_ALL=C grep -aqxF "$path_line" "$HOME/$file" 2>/dev/null || continue
    LC_ALL=C grep -avxF "$path_line" "$HOME/$file" > "$state/kept"
    [ $? -le 1 ] || continue
    cat "$state/kept" > "$HOME/$file"
    if [ ! -s "$HOME/$file" ] && grep -qxF "$file" "$state/made-files" 2>/dev/null; then rm -f "$HOME/$file"; fi
  done
}

remove_schedule() {
  local file ours found=1
  ours="$(cd "$bin" 2>/dev/null && pwd -P)"
  ours="${ours:-$bin}/brain"
  for file in "$HOME/Library/LaunchAgents"/*.plist; do
    [ "$(/usr/bin/plutil -extract ProgramArguments.0 raw -o - "$file" 2>/dev/null)" = "$ours" ] || continue
    "$outside/bin/launchctl" bootout "gui/$(id -u)/$(basename "$file" .plist)" > /dev/null 2>&1
    rm -f "$file" && found=0
  done
  return "$found"
}

real_path() {
  if [ -d "$1" ]; then (cd "$1" && pwd -P); else printf '%s/%s\n' "$(real_path "$(dirname "$1")")" "$(basename "$1")"; fi
}

lower() { printf '%s' "$1" | tr '[:upper:]' '[:lower:]'; }

protected_place() {
  local path home place folder
  path="$(lower "$1")/"
  data protected | while IFS="$(printf '\t')" read -r place folder; do
    for home in "$(lower "$HOME")" "$(lower "$(real_path "$HOME")")"; do
      case "$folder" in /*) home="" ;; *) home="$home/" ;; esac
      case "$path" in "$home$folder/"*) echo "$place"; return ;; esac
    done
  done
}

names_in() {
  [ -d "$1" ] || return 0
  ls -A "$1" | while IFS= read -r name; do data ignored | grep -qxF "$name" || printf '%s\n' "$name"; done
}

is_free() { [ -z "$(names_in "$1")" ] || [ -d "$1/.brain-setup" ]; }

free_home_folder() {
  local folder="$HOME/Brain" number=2
  while ! is_free "$folder"; do folder="$HOME/Brain-$number"; number=$((number + 1)); done
  echo "$folder"
}

check_folder() {
  local place folder names count
  [ -f "$brain/brain.json" ] && [ ! -d "$brain/.brain-setup" ] && return
  place="$(protected_place "$brain")"
  if [ -n "$place" ]; then
    folder="$(free_home_folder)"
    for_the_user "$(say protected place "$(say "place_$place")" folder "$folder")"
    for_the_agent "on a yes, run: $(again "--brain \"$folder\" --language $language${from:+ --from $from}"). On a no, stop: nothing was made."
    exit 3
  fi
  is_free "$brain" && return
  names="$(names_in "$brain" | head -5 | awk 'NR > 1 { printf ", " } { printf "%s", $0 }')"
  count="$(names_in "$brain" | wc -l | tr -d ' ')"
  [ "$count" -le 5 ] || names="$names $(say and_more count $((count - 5)))"
  for_the_user "$(say not_empty names "$names")"
  exit 4
}

check_system() {
  local version free used
  version="$("$outside/usr/bin/sw_vers" -productVersion)"
  case "$(uname -m)" in arm64) system=macos-arm64 ;; x86_64) system=macos-x64 ;; *) system="" ;; esac
  [ "$(/usr/sbin/sysctl -n hw.optional.arm64 2>/dev/null)" != 1 ] || system=macos-arm64
  system="${UB_INSTALL_SYSTEM:-$system}"
  if [ -z "$system" ]; then for_the_user "$(say system_unknown version "$(uname -m)")"; exit 5; fi
  if ! is_newer_or_same "$OLDEST_MACOS" "$version"; then for_the_user "$(say system_old needed "macOS $OLDEST_MACOS" version "macOS $version")"; exit 5; fi
  free=$(($(df -k "$HOME" | awk 'NR == 2 { print $4 }') / 1024))
  used="$(du -sk "$root" 2>/dev/null | awk '{ print int($1 / 1024) }')"
  if [ $((free + ${used:-0})) -lt "$MB_NEEDED" ]; then
    for_the_user "$(say no_space needed "$(gigabytes "$MB_NEEDED")" free "$(gigabytes "$free")")"
    exit 5
  fi
}

gigabytes() { awk -v mb="$1" 'BEGIN { printf "%.1f", mb / 1000 }'; }

stop_beside_another() {
  local other
  other="$(cat "$root/running/pid" 2>/dev/null)"
  if [ -n "$other" ] && ps -p "$other" -o command= 2>/dev/null | grep -q install; then
    for_the_user "$(say running what "$(cat "$state/progress" 2>/dev/null)")"
    for_the_agent "wait for that run, or read $state/progress"
    exit 6
  fi
}

take_turn() {
  mkdir "$root/running" 2>/dev/null || stop_beside_another
  mkdir -p "$root/running"
  echo $$ > "$root/running/pid"
  trap 'rm -rf "$root/running"' EXIT
}

set_identity() {
  owner="$("$bin/git" config --global user.name)"
  email="$("$bin/git" config --global user.email)"
  [ -n "$owner" ] || owner="$(id -F 2>/dev/null)"
  [ -n "$owner" ] || owner="$(id -un)"
  [ -n "$email" ] || email="$PLACEHOLDER_EMAIL"
  export GIT_AUTHOR_NAME="$owner" GIT_COMMITTER_NAME="$owner" GIT_AUTHOR_EMAIL="$email" GIT_COMMITTER_EMAIL="$email"
}

check_tools() {
  local tool name stamps scratch="$root/check"
  progress 7 "$(say checking)"
  for tool in $TOOLS; do
    name="$tool"
    [ "$tool" = python ] && name=python3
    "$bin/$name" --version >> "$log" 2>&1 || { rm -f "$state/$tool"; failed "$tool" why_start; }
  done
  stamps="$(for tool in $TOOLS; do stamp_of "$tool"; echo; done)"
  [ "$(stamp_of checked)" = "$stamps" ] && return
  rm -rf "$scratch" && mkdir "$scratch"
  data sample > "$scratch/sample.pdf"
  "$bin/markitdown" "$scratch/sample.pdf" 2>> "$log" | grep -q "The harbour opens in May" || check_failed check_pdf
  "$bin/brain" init "$scratch/brain" --owner "$owner" >> "$log" 2>&1 || check_failed check_brain
  (
    cd "$scratch/brain" && printf '%s\n' "$FAKE_KEY" > key.md && "$bin/git" add key.md &&
    ! "$bin/git" commit -q -m "a made-up key" && echo "no key" > key.md && "$bin/git" add key.md && "$bin/git" commit -q -m "no key"
  ) >> "$log" 2>&1 || check_failed check_scan
  rm -rf "$scratch"
  printf '%s' "$stamps" > "$state/checked"
}

find_copy() {
  if ! "$bin/gh" auth status --hostname github.com >> "$log" 2>&1; then
    for_the_user "$(say sign_in)"
    for_the_agent "run \"$bin/gh\" auth login --hostname github.com --git-protocol https --web, and give the user the page and the one-time code it prints. When it ends, run \"$bin/gh\" auth setup-git, then: $(again "$asked")"
    exit 3
  fi
  [ "$from" = github ] || return 0
  for_the_user "$(say which_copy)"
  for_the_agent "list them for the user with \"$bin/gh\" repo list --visibility private --limit 200. When they have chosen, run: $(again "--brain \"$brain\" --language $language --from <owner>/<name>")"
  exit 3
}

fetch_copy() {
  local why=""
  GIT_TERMINAL_PROMPT=0 GIT_SSH_COMMAND="ssh -o BatchMode=yes" "$bin/gh" repo clone "$from" "$1" >> "$log" 2>&1 < /dev/null || why=copy_failed
  [ -n "$why" ] || [ -f "$1/brain.json" ] || why=copy_no_brain
  [ -n "$why" ] || return 0
  rm -rf "$brain/.brain-setup"
  asked="--brain \"$brain\" --language $language --from github"
  stop_with "$(say "$why" name "$from")" ""
}

name_in_git() {
  local key value
  for key in name email; do
    [ "$key" = name ] && value="$owner" || value="$email"
    [ -n "$("$bin/git" -C "$1" config "user.$key")" ] || "$bin/git" -C "$1" config "user.$key" "$value" || return 1
  done
}

bring_up_to_date() {
  "$bin/brain" upgrade --brain "$brain" >> "$log" 2>&1 && return
  for_the_user "$(say copy_upgrade)"
  for_the_agent "run \"$bin/brain\" upgrade --brain \"$brain\", tell the user what its message says, and do what it asks. When it ends well, run: $(again "$asked")"
  exit 1
}

is_scanned() {
  local hook
  hook="$("$bin/git" -C "$1" rev-parse --git-path hooks/pre-commit 2>> "$log")" || return 1
  case "$hook" in /*) ;; *) hook="$1/$hook" ;; esac
  [ -x "$hook" ] && grep -qE "$(data scan)" "$hook"
}

not_scanned() {
  for_the_user "$(say unscanned)"
  for_the_agent "run \"$bin/brain\" upgrade --brain \"$brain\" and read what it says about the secret scan. Tell the user why it isn't on, and add the line it gives to their own hook only after a yes. If it says nothing about it, the folder isn't in Git: tell the user, and ask before you run git init. When it is on, run: $(again "$asked")"
  exit 1
}

make_brain() {
  local staging="$brain/.brain-setup" name
  if [ ! -d "$staging" ] && [ -f "$brain/brain.json" ]; then
    progress 8 "$(say brain_there)"
    name_in_git "$brain" >> "$log" 2>&1 || check_failed check_brain
  else
    if [ -n "$from" ]; then find_copy; progress 8 "$(say bringing)"; else progress 8 "$(say making)"; fi
    if [ ! -f "$staging/ready" ] || [ "$(cat "$staging/ready")" != "$from" ]; then
      rm -rf "$staging"
      mkdir -p "$staging" || check_failed check_brain
      if [ -n "$from" ]; then fetch_copy "$staging/brain"
      else "$bin/brain" init "$staging/brain" --owner "$owner" >> "$log" 2>&1 || check_failed check_brain
      fi
      name_in_git "$staging/brain" >> "$log" 2>&1 || check_failed check_brain
      [ -n "$from" ] || (
        cd "$staging/brain" &&
        "$bin/brain" log setup - step=started result=done --brain . --json && "$bin/brain" log setup - step=prerequisites result=done --brain . --json &&
        "$bin/git" add --all && "$bin/git" commit -q -m "setup: prerequisites"
      ) >> "$log" 2>&1 || check_failed check_brain
      printf '%s' "$from" > "$staging/ready"
    fi
    ls -A "$staging/brain" | while IFS= read -r name; do
      if [ -e "$brain/$name" ]; then
        for_the_user "$(say in_the_way name "$name")"
        for_the_agent "when the user moved it, run: $(again "$asked")"
        exit 1
      fi
      mv "$staging/brain/$name" "$brain/$name" || check_failed check_brain
    done || exit 1
    rm -rf "$staging"
  fi
  if [ -n "$from" ] || ! is_scanned "$brain"; then bring_up_to_date; fi
  is_scanned "$brain" || not_scanned
  "$bin/brain" status --brain "$brain" --json 2>> "$log" | grep -q '"ok": *true' || check_failed check_brain
}

ready() {
  local open restart=""
  env PATH="$given_path" "$bin/brain" --version >> "$log" 2>&1 || restart="$(say ready_restart)"
  if [ "$brain" = "$(pwd -P)" ]; then open="$(say ready_here)"; else open="$(say ready_there folder "$brain")"; fi
  for_the_user "$(say ready)" "$open" "$restart"
  for_the_agent "in this chat, start the tools by their full path: \"$bin/brain\", and git, gh, node, python3 and markitdown beside it"
  [ -z "$from" ] || for_the_agent "what stays on the other computer is the schedule, the Notion token and the connections to apps. Connect Notion here when the user asks for something that needs it, and leave the schedule off until a catch-up has ended well here"
}

install_tools() {
  local number=0 tool
  for tool in $TOOLS; do
    number=$((number + 1))
    if [ "$tool" = "$fallback" ] && ! uses_fallback "$tool"; then use_fallback "$tool"; fi
    if is_done "$tool"; then progress "$number" "$(label "$tool"): $(say tool_ready)"; continue; fi
    case "$tool" in
      markitdown) install_markitdown ;;
      brain) install_brain ;;
      *) install_archive "$tool" "$number" ;;
    esac
  done
  mkdir -p "$bin"
  for tool in $TOOLS; do launcher "$tool"; done
}

install() {
  if [ "$mode" = brain ]; then check_folder; fi
  check_system
  mkdir -p "$state" "$downloads" || exit 1
  take_turn
  : > "$log"
  [ "$script" -ef "$root/install.sh" ] || write_if_new "$root/install.sh" 755 < "$script"
  printf '%s' "$language" > "$state/language"
  install_tools
  set_identity
  check_tools
  rm -rf "$downloads"
  add_path_lines
  if [ "$mode" = tools ]; then for_the_user "$(say updated version "$(pin brain 3)")"; return; fi
  make_brain
  ready
}

update() {
  local file address="$(data address)"
  if [ -n "$version" ] && [ "$version" != latest ]; then
    [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$ ]] || usage
    if ! is_newer_or_same "$(data before | cut -f 1)" "${version%%-*}"; then install_older_brain; return; fi
  fi
  case "$version" in ""|latest) address="$address/latest/download/install-macos.sh" ;; *) address="$address/download/v$version/install-macos.sh" ;; esac
  stop_beside_another
  file="$(mktemp -d)/install-macos.sh"
  curl --fail --silent --show-error --location --retry 3 --connect-timeout 30 --output "$file" "$address" || { for_the_user "$(say failed tool brain why "$(say why_download)")"; exit 1; }
  rm -f "$state/brain"
  exec /bin/bash "$file" --tools-only --language "$language"
}

uninstall() {
  local gh_left="" sign_in="" schedule="" piece host
  if [ ! -d "$state" ]; then for_the_user "$(say uninstalled_nothing)"; return; fi
  for host in https://github.com https://gist.github.com; do
    if [ -x "$bin/git" ] && "$bin/git" config --global --get-all "credential.$host.helper" 2>/dev/null | grep -qF "$root"; then
      sign_in="$sign_in${sign_in:+; }git config --global --unset-all credential.$host.helper"
    fi
  done
  [ ! -d "$HOME/.local/state/gh" ] || gh_left="$(say left_gh folder "~/.local/state/gh")"
  if remove_schedule; then schedule="$(say uninstalled_schedule)"; fi
  remove_path_lines
  for piece in node git gh python markitdown cli; do rm -rf "${root:?}/$piece" "$root/$piece.new"; done
  rm -rf "$bin" "$downloads" "$root/check" "$root/running" "$state"
  rm -f "$root/path.sh" "$root/install.sh" "$log"
  rmdir "$root" 2>/dev/null
  [ -z "$sign_in" ] || sign_in="$(say left_sign_in command "$sign_in")"
  for_the_user "$(say uninstalled)" "$schedule" "$gh_left" "$sign_in"
}

main() {
  local wanted_language=""
  mode="" brain="" version="" fallback="" asked="" from=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --brain) [ $# -gt 1 ] && [ -n "$2" ] || usage; mode=brain; brain="$2"; shift 2 ;;
      --tools-only) mode=tools; shift ;;
      --update) mode=update; shift; case "${1:-}" in ""|--*) ;; *) version="$1"; shift ;; esac ;;
      --uninstall) mode=uninstall; shift ;;
      --from) [[ "${2:-}" =~ ^(github|[A-Za-z0-9][A-Za-z0-9-]*/[A-Za-z0-9._][A-Za-z0-9._-]*)$ ]] || usage; from="$2"; shift 2 ;;
      --fallback) case "${2:-}" in git|node|gh|python) fallback="$2" ;; *) usage ;; esac; shift 2 ;;
      --language) case "${2:-}" in en|es) wanted_language="$2" ;; *) usage ;; esac; shift 2 ;;
      *) usage ;;
    esac
  done
  [ -n "$mode" ] || usage
  [ -z "$from" ] || [ "$mode" = brain ] || usage
  language="${wanted_language:-$(stamp_of language)}"
  [ -n "$language" ] || language=en
  export PATH=/usr/bin:/bin:/usr/sbin:/sbin
  export LC_ALL=en_US.UTF-8
  unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE NODE_OPTIONS PYTHONHOME PYTHONPATH
  case "$mode" in
    update) asked="--update $version --language $language"; update ;;
    uninstall) uninstall ;;
    tools) asked="--tools-only --language $language"; install ;;
    brain)
      brain="$(real_path "$brain")"
      asked="--brain \"$brain\" --language $language${from:+ --from $from}"
      install ;;
  esac
}

main "$@"
