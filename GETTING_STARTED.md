# Getting started

## Create the spreadsheet and bound Apps Script project

1. Create a new, blank Google spreadsheet for Common Cents. Use a disposable test spreadsheet when testing initialization; the initialization action adds tabs and their configured contents.
2. In the spreadsheet, select **Extensions → Apps Script**. This creates and opens an Apps Script project bound to that spreadsheet.
3. In the Apps Script editor, open **Project Settings** and copy the **Script ID**.
4. Copy the repository's `.clasp.json` to `.clasp.local.json` in the repository root, then set `scriptId` in `.clasp.local.json` to the copied Script ID. This local config is gitignored, so each user can target their own Apps Script project. The spreadsheet ID from the spreadsheet URL is not used by `clasp push`; clasp targets the bound script project using its Script ID.

The Script ID tells clasp which Apps Script project to update. Treat it as a project identifier, not as a credential. Do not add Google authentication credentials or tokens to the repository.

## Prepare clasp access

Before pushing code:

1. Use Node.js 26 with its bundled npm. Node.js 26 includes npm 11.10.0 or newer, which supports the repository's 72-hour release-age setting. The root `.npmrc` also disables automatic dependency lifecycle scripts.
2. From the repository root, run `npm ci` to install the locked development dependencies, including clasp and the dependencies needed to build the private API locally. This is the only local npm install required; do not run `npm ci` inside `src/cloud-run/private-api`.
3. Enable the Apps Script API for the Google account at <https://script.google.com/home/usersettings>.
4. Run `./node_modules/.bin/clasp login` and sign in with the Google account that can edit the bound Apps Script project. See Google's [clasp guide](https://developers.google.com/apps-script/guides/clasp) for CLI details.

The root install also supplies the dependencies for building the private API locally. Do not run an npm install inside `src/cloud-run/private-api`; its isolated `package.json` and lockfile declare the runtime and build dependencies Cloud Run installs when building from that directory.

## Build and push the Apps Script project

Before building, complete the project configuration section below so the local manifest override exists. Then return here to build and push.

1. Build the deployable files:

   ```sh
   npm run build:apps-script
   ```

   This validates and embeds the workbook definition, compiles the Apps Script and dialog TypeScript, and creates `dist/apps-script`.

2. Check which generated files clasp will use:

   ```sh
   npx clasp status --project .clasp.local.json
   ```

   Before continuing, confirm the Script ID in `.clasp.local.json` matches the bound project shown in Apps Script **Project Settings**, and review the file list. `clasp push` uploads the local project files and can overwrite matching files in the remote project.

3. Push the built project:

   ```sh
   npm run deploy:apps-script
   ```

   This script runs the build again, then runs `clasp push --project .clasp.local.json`. It updates the Apps Script project's source files. It does not create a version or publish a web app, add-on, or executable deployment.

   If clasp reports an authentication or access error, run `npx clasp login` again with an account that can edit the bound script, and confirm that the Apps Script API is enabled for that account. For `clasp push` behavior and versioned deployments, see Google's [clasp guide](https://developers.google.com/apps-script/guides/clasp).

4. Open the spreadsheet and reload it. Confirm the **Common Cents** menu appears. Choose **Initialize spreadsheet…**, authorize the script if prompted, and confirm setup. This changes the test spreadsheet by creating the configured tabs and setup rules. Run initialization again to check that a repeated run reports that setup is already complete.

   On the first run, Google requires you to authorize the bound Apps Script project for the spreadsheet and user-interface scopes declared in `appsscript.json`. Review the consent screen and approve access with the Google account that owns or can edit the test spreadsheet. Authorization is normally a one-time step per user and project; Google may prompt again if the code starts requiring additional scopes. See Google's [authorization guide](https://developers.google.com/apps-script/guides/services/authorization).

## Configure the Apps Script project

Create `.appsscript.local.json` in the repository root. This gitignored file contains project-specific manifest settings; keep shared settings such as runtime version and OAuth scopes in the tracked `appsscript.json`. For example:

```json
{
  "timeZone": "America/New_York"
}
```

Replace the example with the project's IANA time zone. The build merges the local JSON over the tracked manifest to produce the single `dist/apps-script/appsscript.json` that clasp pushes. Local top-level fields override matching tracked fields. Install `jq` to enable this merge. See Google's [manifest reference](https://developers.google.com/apps-script/manifest/#timeZone).

The spreadsheet has its own time zone; set it separately in **File → Settings** in Google Sheets. Common Cents uses the spreadsheet time zone for workbook date operations, so configure both to the intended time zone.

Set the private API URL as a Script Property in Apps Script **Project Settings → Script Properties**:

| Property             | Value                                                                    |
| -------------------- | ------------------------------------------------------------------------ |
| `PRIVATE_API_ORIGIN` | The deployed API's HTTPS `private_api_url` output, with no `/hello` path |

To read the output from the configured production state, run this from the repository root:

```sh
cd infrastructure/production && ../.tools/opentofu/tofu output -raw private_api_url
```

Copy the resulting service origin into the property value and save the script properties. Script Properties are stored separately from the manifest and are not set by `clasp push`. The private API smoke test reads this value when `testPrivateApiHello` runs.

## Create the `COLUMN_REF` named function

Bootstrap installs formulas that call `COLUMN_REF`. Create this named function once in the spreadsheet so those formulas can resolve logical tab and column IDs to their current data ranges. Until it exists, dependent formula cells may display `#NAME?`; creating the function afterward should resolve them without rerunning initialization.

1. In Google Sheets, open **Data → Named functions**, then choose **Add new function**. See Google's [named function instructions](https://support.google.com/docs/answer/12504534).
2. Set **Function name** to `COLUMN_REF`.
3. Set **Function description** to: `Returns the configured data range for the specified logical tab and column IDs`
4. Add these argument placeholders:

   | Placeholder | Description                                 | Example        |
   | ----------- | ------------------------------------------- | -------------- |
   | `tab_id`    | Logical ID of the tab containing the column | `transactions` |
   | `column_id` | Logical ID of the column on that tab        | `amount`       |

5. Paste this into **Formula definition**:

   ```text
   =IF(OR(tab_id="",column_id="",LOWER(tab_id)="tab-layout"),NA(),IF(COUNTIFS('Tab Layout'!$A$2:$A$1001,tab_id,'Tab Layout'!$C$2:$C$1001,column_id)<>1,NA(),INDIRECT(INDEX(FILTER('Tab Layout'!$G$2:$G$1001,'Tab Layout'!$A$2:$A$1001=tab_id,'Tab Layout'!$C$2:$C$1001=column_id),1))))
   ```

6. Continue through the dialog and save the function.
7. In an empty cell, enter `=COLUMNS(COLUMN_REF("transactions","amount"))`. It should return `1`. Remove the temporary formula afterward.

The function returns an error for blank IDs, the `tab-layout` ID, or a logical pair that does not have exactly one mapping row. The ranges above cover the 1,000 configured Tab Layout data rows.

## Optional: disable the default Compute Engine service account

Use this optional hardening step only when the Google Cloud project contains no resources other than the Common Cents infrastructure managed by OpenTofu. Disabling the default Compute Engine service account can break virtual machines or other workloads that use it. Common Cents' three Cloud Run functions use dedicated service accounts, so they do not need this default account.

Depending on project policy, Google may grant the default Compute Engine service account the project-wide Editor role. That role includes permission to invoke Cloud Run services. Disabling the account prevents it from being used while leaving its IAM grants in place. If you later enable the account, those grants become usable again. See Google's [default service account guidance](https://docs.cloud.google.com/compute/docs/access/service-accounts) and [instructions for disabling service accounts](https://docs.cloud.google.com/iam/docs/service-accounts-disable-enable).

Find the project number, then substitute your project ID and number in the disable command:

```sh
gcloud projects describe PROJECT_ID --format='value(projectNumber)'
gcloud iam service-accounts disable PROJECT_NUMBER-compute@developer.gserviceaccount.com \
  --project=PROJECT_ID
```

To restore the account later, run:

```sh
gcloud iam service-accounts enable PROJECT_NUMBER-compute@developer.gserviceaccount.com \
  --project=PROJECT_ID
```

Keep the project ID and number consistent with the OpenTofu deployment.
