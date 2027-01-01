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
expected_sheets = ['Analysis', 'Equipment', 'Functions', 'FMEA', 'FMES']
assert workbook.sheetnames == expected_sheets, f'Expected five compact worksheets: {workbook.sheetnames}'
main_headers = {
    'Analysis': 'Configuration Key',
    'Equipment': 'Equipment Key',
    'Functions': 'Function Key',
    'FMEA': 'Failure Mode Key',
    'FMES': 'FMES Key'
}
header_rows = {}
headers_by_sheet = {}
for worksheet in workbook.worksheets:
    header_row = next((row for row in range(1, worksheet.max_row + 1) if worksheet.cell(row, 1).value == main_headers[worksheet.title]), None)
    assert header_row, f'{worksheet.title}: main table header missing'
    header_rows[worksheet.title] = header_row
    headers_by_sheet[worksheet.title] = {worksheet.cell(header_row, column).value: column for column in range(1, worksheet.max_column + 1)}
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

for sheet_name, key_header in [('Equipment', 'Equipment Key'), ('Functions', 'Function Key'), ('FMEA', 'Failure Mode Key'), ('FMES', 'FMES Key')]:
    worksheet = workbook[sheet_name]
    headers = headers_by_sheet[sheet_name]
    assert worksheet.column_dimensions[get_column_letter(headers[key_header])].hidden, f'{sheet_name}: technical key column should be grouped and hidden'

analysis = workbook['Analysis']
analysis_header = header_rows['Analysis']
metadata_labels = ['Analysis ID', 'Analysis Key', 'Name', 'Revision', 'Description', 'Working Configuration ID', 'Schema']
metadata_cells = {}
for row in range(1, analysis_header):
    for column in range(1, analysis.max_column + 1):
        value = analysis.cell(row, column).value
        if value in metadata_labels:
            metadata_cells[value] = (row, column)
for label in metadata_labels:
    assert label in metadata_cells, f'Analysis metadata missing: {label}'
def metadata_value(label):
    row, column = metadata_cells[label]
    return analysis.cell(row, column + 1).value
analysis_id = metadata_value('Analysis ID')
assert metadata_value('Schema') == 'SafetyEngineeringCompact/2'
section_titles = {analysis.cell(row, 1).value for row in range(1, analysis.max_row + 1)}
for title in [
    'CONFIGURATIONS — REFERENCE', 'CUSTOM PARAMETERS — REFERENCE', 'SEVERITY SCALE — REFERENCE',
    'PROBABILITY SCALE — REFERENCE', 'FUNCTION EQUIPMENT LINKS — REFERENCE',
    'FAILURE MODE FUNCTION LINKS — REFERENCE', 'FMES MEMBERSHIPS — REFERENCE', 'HISTORY — REFERENCE'
]:
    assert title in section_titles, f'Missing Analysis reference section: {title}'
assert 'FUNCTIONS — REFERENCE' not in section_titles
assert 'EQUIPMENT — REFERENCE' not in section_titles

for sheet_name, automatic_headers in {
    'Equipment': ['Attached Function IDs (automatic)', 'Failure Mode IDs (automatic)', 'FMES IDs (automatic)'],
    'Functions': ['Attached Equipment IDs (automatic)', 'Failure Mode IDs (automatic)', 'FMES IDs (automatic)'],
    'FMEA': ['Attached Function IDs (automatic)', 'Attached Function Keys (automatic)'],
    'FMES': ['Contributing Failure Mode IDs (automatic)', 'Contributing Failure Mode Keys (automatic)', 'Calculated Lambda (automatic)', 'Applied Lambda (automatic)', 'Calculation Mode', 'Override Justification']
}.items():
    for header in automatic_headers:
        assert header in headers_by_sheet[sheet_name], f'{sheet_name} column missing: {header}'

for sheet_name in ['FMEA', 'FMES']:
    titles = {workbook[sheet_name].cell(row, 1).value for row in range(1, workbook[sheet_name].max_row + 1)}
    assert not any(isinstance(title, str) and title.endswith(' — REFERENCE') for title in titles), f'{sheet_name}: authoritative reference sections must be centralized in Analysis'

def records(sheet_name):
    worksheet = workbook[sheet_name]
    header_row = header_rows[sheet_name]
    headers = headers_by_sheet[sheet_name]
    result = []
    for row in range(header_row + 1, worksheet.max_row + 1):
        if worksheet.cell(row, 1).value in (None, ''):
            break
        result.append({header: worksheet.cell(row, column).value for header, column in headers.items() if header})
    return result

equipment_ids = {row['Equipment ID'] for row in records('Equipment')}
function_ids = {row['Function ID'] for row in records('Functions')}
failure_mode_ids = {row['Failure Mode ID'] for row in records('FMEA')}
fmes_ids = {row['FMES ID'] for row in records('FMES')}
for row in records('FMEA'):
    assert row['Owning Equipment ID'] in equipment_ids, f"Unknown owning equipment: {row['Owning Equipment ID']}"
def section_records(title):
    worksheet = workbook['Analysis']
    title_row = next(row for row in range(1, worksheet.max_row + 1) if worksheet.cell(row, 1).value == title)
    header_row = title_row + 1
    headers = {worksheet.cell(header_row, column).value: column for column in range(1, worksheet.max_column + 1)}
    result = []
    for row in range(header_row + 1, worksheet.max_row + 1):
        if worksheet.cell(row, 1).value in (None, ''):
            break
        result.append({header: worksheet.cell(row, column).value for header, column in headers.items() if header})
    return result

for row in section_records('FUNCTION EQUIPMENT LINKS — REFERENCE'):
    assert row['Function ID'] in function_ids
    assert row['Equipment ID'] in equipment_ids
for row in section_records('FAILURE MODE FUNCTION LINKS — REFERENCE'):
    assert row['Failure Mode ID'] in failure_mode_ids
    assert row['Function ID'] in function_ids
for row in section_records('FMES MEMBERSHIPS — REFERENCE'):
    assert row['FMES ID'] in fmes_ids
    assert row['Failure Mode ID'] in failure_mode_ids

print(json.dumps({'status': 'PASS', 'sheets': len(workbook.sheetnames), 'analysis': analysis_id, 'headerRows': header_rows}))
