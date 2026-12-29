#!/usr/bin/env node
var message = "Ultimate Brain is now called @PRODUCT@. Your brain, its settings and its schedule stay as they are. To go on, run these lines, one at a time, the last one in your brain's folder.\n"
  + "Ultimate Brain ahora se llama @PRODUCT@. Tu cerebro, sus ajustes y su horario se quedan como están. Para continuar, ejecuta estas líneas, una por una, y la última en la carpeta de tu cerebro.\n"
  + "\n"
  + "npm uninstall -g ultimate-brain\n"
  + "npm install -g @PACKAGE@\n"
  + "brain upgrade --brain .";
var args = process.argv.slice(2);
if (args.indexOf("--json") === -1) process.stderr.write(message + "\n");
else process.stdout.write(JSON.stringify({ ok: false, command: args[0].charAt(0) === "-" ? null : args[0], brain: null, error: { code: "PACKAGE_MOVED", message: message }, warnings: [] }) + "\n");
process.exitCode = 3;
