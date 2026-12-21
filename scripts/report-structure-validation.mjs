export function validateReportStructure(report, path) {
  const errors = [];
  for (const sheet of [report, ...(report.internalSheets ?? [])]) {
    const label = `${path} (${sheet.id})`;
    const ids = new Set();
    const columns = Array.isArray(sheet.columns) ? sheet.columns : [];
    const presentation = sheet.presentation ?? {};
    columns.forEach((column) => {
      if (ids.has(column.id)) errors.push(`${label}: duplicate column id ${column.id}`);
      ids.add(column.id);
      if (column.header !== undefined && sheet.headerRow === undefined)
        errors.push(`${label}: column ${column.id} has a header but no headerRow`);
      if (
        (column.numberFormat !== undefined || column.horizontalAlignment !== undefined) &&
        sheet.dataRows === undefined
      )
        errors.push(`${label}: formatted column ${column.id} has no dataRows interval`);
    });
    if (sheet.headerRow !== undefined && sheet.headerRow > sheet.rows)
      errors.push(`${label}: headerRow exceeds rows`);
    if (sheet.dataRows) {
      if (sheet.dataRows.start > sheet.rows) errors.push(`${label}: dataRows.start exceeds rows`);
      if (sheet.dataRows.end !== undefined && sheet.dataRows.end > sheet.rows)
        errors.push(`${label}: dataRows.end exceeds rows`);
      if (sheet.dataRows.end !== undefined && sheet.dataRows.start > sheet.dataRows.end)
        errors.push(`${label}: dataRows.start exceeds dataRows.end`);
    }
    for (const id of sheet.hiddenColumns ?? [])
      if (!ids.has(id)) errors.push(`${label}: hidden column id ${id} is not declared`);
    for (const row of presentation.rowHeights ?? [])
      for (const number of row.rows)
        if (number > sheet.rows) errors.push(`${label}: row height row ${number} exceeds rows`);
    const ranges = [
      ...(presentation.banding ? [presentation.banding.range] : []),
      ...(presentation.rangeStyles ?? []).flatMap((style) => style.ranges),
    ];
    for (const range of ranges) {
      const rows = [...range.matchAll(/\d+/g)].map(([number]) => Number(number));
      const columns = [...range.matchAll(/[A-Z]+/g)].map(([letters]) =>
        [...letters].reduce((value, letter) => value * 26 + letter.charCodeAt(0) - 64, 0),
      );
      if (rows.some((number) => number > sheet.rows))
        errors.push(`${label}: range ${range} exceeds rows`);
      if (columns.some((number) => number > (sheet.columns?.length ?? 0)))
        errors.push(`${label}: range ${range} exceeds columns`);
    }
  }
  return errors;
}
