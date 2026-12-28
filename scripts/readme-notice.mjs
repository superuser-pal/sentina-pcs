export const READMES = ["README.md", "docs/es/README.md"];

const NOTICE = /^> \*\*(\d+\.\d+\.\d+) (?:isn't published yet|todavía no está publicada),?\*\*.*\n\n/m;

export const noticeVersion = (text) => NOTICE.exec(text)?.[1];

export const withoutNotice = (text, version) => (noticeVersion(text) === version ? text.replace(NOTICE, "") : text);
