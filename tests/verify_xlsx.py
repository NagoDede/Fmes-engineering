import json
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

try:
    from openpyxl import load_workbook
except ImportError:
    print('openpyxl is not installed', file=sys.stderr)
    sys.exit(77)

path = Path(sys.argv[1])
with zipfile.ZipFile(path) as archive:
    for name in archive.namelist():
        if name.endswith('.xml') or name.endswith('.rels'):
            ET.fromstring(archive.read(name))

workbook = load_workbook(path, data_only=False, read_only=False)
required = {'Analysis', 'Configurations', 'Functions', 'Equipment', 'FailureModes', 'FailureEffects', 'FMES', 'FMESMemberships', 'CustomParameters', 'CustomParameterValues', 'SeverityScale', 'ProbabilityScale', 'History'}
missing = required.difference(workbook.sheetnames)
assert not missing, f'Missing worksheets: {sorted(missing)}'
for worksheet in workbook.worksheets:
    assert worksheet.freeze_panes == 'A2', f'{worksheet.title}: header not frozen'
    assert worksheet['A1'].font.bold, f'{worksheet.title}: header not bold'
    assert worksheet['A1'].fill.fill_type == 'solid', f'{worksheet.title}: header fill missing'
    assert worksheet.column_dimensions['A'].width > 0, f'{worksheet.title}: column width missing'
    if worksheet.title != 'ReadMe':
        assert worksheet.auto_filter.ref, f'{worksheet.title}: filter missing'
    if worksheet.max_row >= 2:
        assert worksheet['A2'].alignment.wrap_text, f'{worksheet.title}: wrapped data cell missing'

fmes = workbook['FMES']
headers = {cell.value: cell.column for cell in fmes[1]}
for header in ['CalculatedLambda', 'AppliedLambda', 'CalculationMode', 'OverrideJustification']:
    assert header in headers, f'FMES column missing: {header}'
print(json.dumps({'status': 'PASS', 'sheets': len(workbook.sheetnames), 'analysis': workbook['Analysis']['B2'].value}))
