# Credit Due

**GitHub Pull Requests had 217 minutes of outage between October and December 2026. The contract terms allow 132. Vendors do not send the credit on their own.**

**[Open the live demo](https://rbbtz.github.io/credit-due/)**

![A coral page with a long printed receipt listing outages and the credit owed](docs/screenshot.png)

The outages are real and come from public status pages. The prices are yours to enter.

---

## The problem

Many software contracts promise a level of uptime and owe a credit when it is missed. The customer usually has to notice, add up the minutes and ask before a deadline. [Atlassian](https://www.atlassian.com/legal/sla/service-credits) allows 15 days after the month ends.

So the money goes unclaimed. The outage was last month, the status page is in one place, the contract is in another and nobody owns the sum.

## What I found

The five products here publish their incidents and their terms.

- **GitHub Pull Requests** passed its limit this quarter on outage minutes alone. A claim could be made from January 1 to January 30, 2027.
- **Jira** passed its limit on outage minutes in July, August, September, October and November 2026. Every one of those claim windows has closed.

A status page is evidence. It is not the vendor's own measurement, and the vendor decides.

## Who it is for

**Primary user:** a vendor manager, or the IT or finance lead who renews software contracts.

**Job to be done:** after a bad month, tell me what we can claim, by when, and give me the letter.

## What it does

| Feature | Why it is there |
|---|---|
| Adds up outage minutes from status pages | Overlapping incidents are counted once |
| Keeps outages and slow periods apart | Terms promise uptime, and slowness may not count |
| Shows the claim window | The deadline is what people miss |
| Writes the claim | It lists every incident with its time and link |
| Reads your own monitoring log | Your records are stronger proof than a status page |
| Works for any vendor | Type the terms and the outages |

## Why it looks this way

It is a till receipt, because that is what a claim is: a list of items, a sum and an amount owed. The marks at the foot of the receipt are the days of the period, with a bar for each outage.

The colors come from one set in _A Dictionary of Color Combinations_, which Sanzo Wada began in the 1930s. Every project of mine uses the same set.

## Limits

- **Your contract wins.** These are published terms and yours may differ.
- The [GitHub terms](https://docs.github.com/en/site-policy/site-policy-deprecated/github-enterprise-service-level-agreement) are the last version its documentation publishes, for customers who signed before 2021.
- Vendors measure uptime in their own way, such as by failed requests. A status page can show more or less than that.
- This is not legal advice.

## How I would measure it

These are proposed measures. The project has not been tested with users yet.

- **Outcome:** credits received, as a share of credits that were due
- **Leading signal:** claims sent before their deadline
- **Guardrail:** claims a vendor turns down

## Data

Status pages of GitHub and Atlassian, read December 24, 2026. The page can read them again. To refresh the saved copy:

```
node scripts/get_incidents.js
```

## Run it

Download the folder and open `index.html`. There is nothing to install. Run the tests with Node 20 or later:

```
npm test
```

## About

I'm [Rob Betz](https://github.com/rbbtz), a product manager in Brooklyn. This is an independent project, is not legal advice and is not connected to any vendor named here.

MIT License.
