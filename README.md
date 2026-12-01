# Tax Skyline

An interactive model of the UK income tax and National Insurance system (2026/27 rules) and the cliffs and tapers inside it.

Change rates, thresholds, tapers and reliefs to see the effect on:

- government revenue (static and after behavioural responses)
- take-home income by income group and taxpayer type
- consumer spending
- long-run GDP and year-one demand
- high-earner migration
- personal and business tax burden as a share of GDP
- perverse incentives: the 60% band above £100k, the £100k childcare cliff, child benefit clawback, Universal Credit taper, incorporation and self-employment wedges, pension relief

## Run it

Open `index.html` in a browser. No build step or dependencies.

## Files

- `engine.js` – the model: taxpayer income grid, tax rules, calibration to OBR-scale receipts, behavioural and macro responses
- `app.js` – controls, charts and tables
- `index.html` – page layout and styles

This is a stylised model for exploring trade-offs, not a forecast. Assumptions are listed in the "How the model works" section of the page.
