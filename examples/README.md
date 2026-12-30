# Demonstration Analysis

`Demonstration_Analysis.json` is a version-1 Safety Engineering local database containing analysis `DEMO-001`.

`Demonstration_Analysis.xlsx` contains the same analysis through the controlled visible-worksheet exchange mapping.

The example includes:

- EF-001 Fuel Supply with EF-001.01 Fuel Regulation and EF-002 Fuel Distribution.
- EQ-001 Fuel Metering Unit with EQ-001.01 Actuator, and EQ-002 Fuel Valve.
- Bidirectional function/equipment attachments.
- FM-0001 through FM-0004 with numeric scientific-notation Lambda values.
- GEN configuration effects with severity and probability references.
- Failure-mode, configuration-effect, and FMES custom parameters and values.
- FMES-001 with calculated Lambda and FMES-002 with an explicit justified override.

To open the JSON example, choose **Open Database** in Safety Engineering. To import the workbook, choose **Import XLSX**. If `DEMO-001` already exists locally, review the explicit conflict choices before proceeding.

Regenerate both files after model or mapping changes:

```bash
npm run generate:examples
```
