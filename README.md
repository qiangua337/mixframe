# Mixframe

**A report says the buses got more reliable. Which route improved?** In this fictional case, neither did. Mixframe lets the person presenting a metric change one assumption in front of the room and show the counts behind the result.

Built for the [AWS Amplify Your Ideas Competition](https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas). Category **Workplace Efficiency** · #workplace-efficiency · [MIT](LICENSE)

[Open Mixframe on AWS Amplify](https://mixframe.amplify.app/) · [Watch the two-minute demo](https://youtu.be/a1hzUwMUVbM) · [AWS Agent Toolkit evidence](evidence/toolkit.txt) · [Worked example](examples/transit.csv)

![A ribbon shows how express trips grew to 80 percent of service while the combined on-time rate reached 79 percent](evidence/workbench.jpg)

## Try it locally

Use Node.js 24 and npm. There are no runtime dependencies, analytics services, model keys or external fonts.

```sh
git clone https://github.com/qiangua337/mixframe.git
cd mixframe
npm ci
npm test
npm run build
npm start
```

Visit [127.0.0.1:55291](http://127.0.0.1:55291/). The site uses ES modules, so use the local HTTP server. Only the eight build files in `dist/` are required at runtime.

1. Start with **On-time buses**. With the actual May mix, the overall rate moved from 660 / 1,000 to 790 / 1,000. Both routes lost five percentage points.
2. Choose **April mix**. Holding weights fixed gives 0.20 × 85% + 0.80 × 55% = 61%. The change within routes is −5 percentage points. Changing the weights then adds 18 points, for the observed +13.
3. Select **Break-even**. An express share of 11/30 makes the May rates average to exactly 66%. The slider moves along the line between the two distributions. Its position is the fraction of that shift, not the express share.
4. Open **Check the counts**. Change the May local row to zero successes from zero trips. The observed totals remain visible, but the fixed-mix comparison stops. Undo and replace the numbers with your own.
5. Export a **standalone HTML brief**. Reopen it offline or print it to PDF. You can replace labels before exporting. Counts stay visible.

![The composition at which the observed and reweighted rates tie](evidence/break-even.jpg)

## Bring your own counts

One to twelve mutually exclusive groups, one row per group. Paste a spreadsheet with tab-separated columns or use a UTF-8 CSV. Use whole counts up to one billion per cell. Empty values are rejected. A zero denominator means no observations. A group with no observations in either period is invalid.

```csv
group,before_success,before_total,after_success,after_total
Express,180,200,680,800
Local,480,800,110,200
```

The equivalent Chinese header is `分组,上期成功数,上期总数,本期成功数,本期总数`. Quoted labels, commas, line breaks and spreadsheet paste are covered by the parser tests. A failed import leaves the existing comparison in place. Data is held in memory and cleared on refresh. Do not include personal data in exported reports.

## How it works

- [math.mjs](public/math.mjs) compares integer cross-products for the sign of each change. It builds a common denominator with BigInt for the fixed-mix calculation, then converts for display. A reversal requires a strictly opposite direction in **every** comparable group. A tie is not a reversal.
- [chart.mjs](public/chart.mjs) draws adjoining ribbons whose widths are group shares. Select a group to isolate it or play the shift. Rates are held constant during interpolation. Click the same group to clear the focus.
- [data.mjs](public/data.mjs) validates counts and labels before changing the active view. [brief.mjs](public/brief.mjs) exports a script-free report with its own source counts, arithmetic, scenario and limitations.
- [Tests](tests/) cover exact ties, reversals in either direction, missing groups, the contribution identity, adversarial labels and reproducible multi-group cases. Run `npm test` to see the assertions.

The split uses earlier shares as the reference, then changes shares at later rates. Another reference can allocate the interaction differently. It is an accounting identity, not a causal estimate. The user must check consistent definitions, comparable populations, overlap and small samples.

## How Amplify shaped the build

I used Codex with the AWS Amplify skill installed by the official AWS Agent Toolkit. [Redacted CLI output](evidence/toolkit.txt) records the detected skill and version, the frontend-only initialization and the actual build. [amplify.jsonc](amplify.jsonc) is the Gen 3 configuration. The application is a static frontend with local computation, so it needs no database, identity provider or always-running server. The app's content policy blocks external data connections.

```sh
aws agent-toolkit add-skill --skill-name aws-amplify --agent codex
aws agent-toolkit list-installed-skills --agent codex
aws amplifygen3 local init --type frontend-only
npm run build
```

The first three steps describe the build process. They are unnecessary for local use. For deployment, sign in to an AWS project, verify the Basic plan and target region, check the app name and deploy a preview before promoting a release. [Official Amplify instructions](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-with-ai-agents.html).

The design, code, data and motion graphics were created for this event with AI assistance. All example data is fictional.
