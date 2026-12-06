# Getting started

## Create the spreadsheet and bound Apps Script project

1. Create a new, blank Google spreadsheet for Common Cents.
2. In the spreadsheet, select **Extensions → Apps Script**. This creates and opens an Apps Script project bound to that spreadsheet.
3. In the Apps Script editor, open **Project Settings** and copy the **Script ID**.
4. Copy the repository's `.clasp.json` to `.clasp.local.json` in the repository root, then set `scriptId` in `.clasp.local.json` to the copied Script ID. This local config is gitignored, so each user can target their own Apps Script project. The spreadsheet ID from the spreadsheet URL is not used by `clasp push`; clasp targets the bound script project using its Script ID.

The Script ID tells clasp which Apps Script project to update. Treat it as a project identifier, not as a credential. Do not add Google authentication credentials or tokens to the repository.

## Prepare clasp access

Before pushing code:

1. From the repository root, run `npm ci` to install the locked development dependencies, including clasp.
2. Enable the Apps Script API for the Google account at <https://script.google.com/home/usersettings>.
3. Run `npx clasp login` and sign in with the Google account that can edit the bound Apps Script project.

Run `npm run deploy:apps-script` to compile TypeScript and SCSS, prepare the Apps Script files, and push them to the project configured in `.clasp.local.json`. This updates the script project; it does not create a versioned or published web app or add-on deployment.
