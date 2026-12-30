import json
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

try:
    from openpyxl import load_workbook
    from openpyxl.utils import get_column_letter
except ImportError:
    print('openpyxl is not installed', file=sys.stderr)
    sys.exit(77)

path = Path(sys.argv[1])
with zipfile.ZipFile(path) as archive:
    for name in archive.namelist():
        if name.endswith('.xml') or name.endswith('.rels'):
            ET.fromstring(archive.read(name))

workbook = load_workbook(path, data_only=False, read_only=False)
assert workbook.sheetnames == ['FMEA', 'FMES'], f'Expected two compact worksheets: {workbook.sheetnames}'
main_headers = {'FMEA': 'Failure Mode Key', 'FMES': 'FMES Key'}
header_rows = {}
for worksheet in workbook.worksheets:
    header_row = next((row for row in range(1, worksheet.max_row + 1) if worksheet.cell(row, 1).value == main_headers[worksheet.title]), None)
    assert header_row, f'{worksheet.title}: main table header missing'
    header_rows[worksheet.title] = header_row
    assert worksheet.freeze_panes == f'A{header_row + 1}', f'{worksheet.title}: main header not frozen'
    assert worksheet['A1'].font.bold, f'{worksheet.title}: title not bold'
    assert worksheet['A1'].fill.fill_type == 'solid', f'{worksheet.title}: title fill missing'
    header = worksheet.cell(header_row, 1)
    assert header.font.bold, f'{worksheet.title}: header not bold'
    assert header.fill.fill_type == 'solid', f'{worksheet.title}: header fill missing'
    assert worksheet.column_dimensions['A'].width > 0, f'{worksheet.title}: column width missing'
    assert worksheet.auto_filter.ref, f'{worksheet.title}: filter missing'
    if worksheet.max_row > header_row:
        assert worksheet.cell(header_row + 1, 1).alignment.wrap_text, f'{worksheet.title}: wrapped data cell missing'

fmea = workbook['FMEA']
fmea_header = header_rows['FMEA']
fmea_headers = {fmea.cell(fmea_header, column).value: column for column in range(1, fmea.max_column + 1)}
assert fmea.column_dimensions[get_column_letter(fmea_headers['Failure Mode Key'])].hidden, 'Technical key column should be grouped and hidden'
assert not fmea.column_dimensions[get_column_letter(fmea_headers['Failure Mode ID'])].hidden, 'Engineering ID column must remain visible'
analysis_row = next(row for row in range(1, fmea_header) if fmea.cell(row, 1).value == 'Analysis ID')
analysis_id = fmea.cell(analysis_row, 2).value
section_titles = {fmea.cell(row, 1).value for row in range(1, fmea.max_row + 1)}
for title in ['FUNCTIONS — REFERENCE', 'EQUIPMENT — REFERENCE', 'FUNCTION EQUIPMENT LINKS — REFERENCE', 'FAILURE MODE FUNCTION LINKS — REFERENCE']:
    assert title in section_titles, f'Missing FMEA reference section: {title}'

fmes = workbook['FMES']
fmes_header = header_rows['FMES']
headers = {fmes.cell(fmes_header, column).value: column for column in range(1, fmes.max_column + 1)}
for header in ['Calculated Lambda (automatic)', 'Applied Lambda (automatic)', 'Calculation Mode', 'Override Justification']:
    assert header in headers, f'FMES column missing: {header}'
fmes_sections = {fmes.cell(row, 1).value for row in range(1, fmes.max_row + 1)}
for title in ['CONFIGURATIONS — REFERENCE', 'CUSTOM PARAMETERS — REFERENCE', 'SEVERITY SCALE — REFERENCE', 'PROBABILITY SCALE — REFERENCE', 'FMES MEMBERSHIPS — REFERENCE', 'HISTORY — REFERENCE']:
    assert title in fmes_sections, f'Missing FMES reference section: {title}'
print(json.dumps({'status': 'PASS', 'sheets': len(workbook.sheetnames), 'analysis': analysis_id, 'headerRows': header_rows}))
