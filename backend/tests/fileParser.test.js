// Pins the XLSX parsing behaviour the upload route relies on, so a SheetJS
// upgrade that changes headers, blank cells or text formatting fails here.
const fs = require('fs');
const os = require('os');
const path = require('path');
const XLSX = require('xlsx');
const { parseFile } = require('../src/services/fileParser');

describe('parseFile (XLSX/XLS)', () => {
  let dir;

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'file-parser-'));
  });

  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  function writeWorkbook(filename, sheets) {
    const workbook = XLSX.utils.book_new();
    for (const [name, data] of sheets) {
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(data), name);
    }
    const filePath = path.join(dir, filename);
    XLSX.writeFile(workbook, filePath);
    return filePath;
  }

  const data = [
    ['Order', 'Status', 'Qty', 'Plant'],
    ['000123', 'REL', 1500.5, 'P1'],
    ['000124', 'CRTD', 0, null]
  ];

  test.each(['orders.xlsx', 'orders.xls'])('reads the first sheet of %s as text rows', (filename) => {
    const filePath = writeWorkbook(filename, [
      ['Data', data],
      ['Ignored', [['Other'], ['x']]]
    ]);

    expect(parseFile(filePath, filename)).toEqual({
      headers: ['Order', 'Status', 'Qty', 'Plant'],
      rows: [
        { Order: '000123', Status: 'REL', Qty: '1500.5', Plant: 'P1' },
        { Order: '000124', Status: 'CRTD', Qty: '0', Plant: null }
      ],
      rawRows: 2
    });
  });

  test('returns formatted date text rather than the serial number', () => {
    const sheet = { A1: { t: 's', v: 'Due' }, A2: { t: 'n', v: 45306, z: 'yyyy-mm-dd' }, '!ref': 'A1:A2' };
    const workbook = { SheetNames: ['Data'], Sheets: { Data: sheet } };
    const filePath = path.join(dir, 'dates.xlsx');
    XLSX.writeFile(workbook, filePath);

    expect(parseFile(filePath, 'dates.xlsx').rows).toEqual([{ Due: '2024-01-15' }]);
  });

  test('returns no headers or rows for a sheet with only a header row', () => {
    const filePath = writeWorkbook('empty.xlsx', [['Data', [['Order']]]]);

    expect(parseFile(filePath, 'empty.xlsx')).toEqual({ headers: [], rows: [], rawRows: 0 });
  });
});
