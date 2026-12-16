import { BadRequestException } from '@nestjs/common';

/** Parse RFC 4180-style quoted fields, including escaped quotes and line breaks. */
export function parseStudentCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let closed = false;
  const invalid = () => {
    throw new BadRequestException('Invalid CSV quoting or row count');
  };
  const finishField = () => {
    row.push(field);
    field = '';
    closed = false;
  };
  const finishRow = () => {
    finishField();
    rows.push(row);
    row = [];
    if (rows.length > 1001) invalid();
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else field += char;
    } else if (char === ',') finishField();
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      finishRow();
    } else if (char === '"') {
      if (field || closed) invalid();
      quoted = true;
    } else {
      if (closed) invalid();
      field += char;
    }
    if (row.length > 3 || field.length > 512) invalid();
  }
  if (quoted) invalid();
  if (field || row.length || closed) finishRow();
  if (
    !rows.length ||
    rows[0]!.length !== 3 ||
    rows[0]!.map((value) => value.trim()).join(',') !== 'name,class,rollNumber'
  ) {
    throw new BadRequestException('CSV header must be name,class,rollNumber');
  }
  return rows.slice(1);
}
