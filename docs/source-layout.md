# Source layout

- Put each dialog in its own `src/apps-script/client/dialogs/<DialogName>/` directory with matching `<DialogName>.html`, `<DialogName>.ts`, and `<DialogName>.scss` files. The HTML template must contain `<!-- SHARED_FONT_LINKS -->` and `<!-- <DIALOG_NAME>_STYLES -->` in its `<head>`, plus `<!-- <DIALOG_NAME>_SCRIPT -->` where the inline script should go; the build replaces each marker exactly once. Shared font links live in `src/apps-script/client/shared-font-links.html` and are included at the shared marker during the client build.
- Keep dialog behavior in TypeScript files in that dialog directory, with its `*.spec.ts` test alongside it. Vitest discovers those specs.
- Use `src/apps-script/client/shared.scss` for styles shared by every dialog. Each dialog SCSS file must start with `@use "shared";`; the build compiles it with the dialog's SCSS and inserts the result at that dialog's styles marker.
- Put server-side Apps Script TypeScript in `src/apps-script/server/`, with each `*.spec.ts` test alongside its source file.
- Put reusable server-side helpers in `src/apps-script/server/shared/`. Place validation there when multiple dialogs actually need the same behavior; do not centralize dialog-specific checks speculatively.
- Run `npm test` to execute the Vitest suite.

The server TypeScript configuration emits global scripts for Apps Script, so server files must not use ES module `import` or `export` statements. Client TypeScript is bundled by esbuild into an IIFE before it is inlined in each dialog HTML file, so client modules can use imports.
