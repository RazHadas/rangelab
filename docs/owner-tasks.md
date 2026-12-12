# Owner tasks: things only the owner can do

Claude does everything else. These need the owner's money, accounts or hands. Updated 2026-12-12.

## 1. Buy the domain rlpoker.org
- Buy it (Cloudflare Registrar is at cost, about $10 a year). It was free on 2026-12-12 (RDAP check).
- Then tell Claude "bought". Claude adds the DNS records, sets GitHub Pages to the domain and switches `SITE_URL`
  (steps in `docs/seo/domain-switch.md`).
- Players who installed the app reinstall it from the new address; progress stays on the old address.

## 2. Search engines (after the domain works)
- Google Search Console: add the domain property, verify by DNS, submit `sitemap.xml`.
- Bing Webmaster Tools: import from Search Console (one click).

## 3. Posts from your own accounts
- Show HN on Hacker News: draft title and first comment are ready (ask Claude for them).
- itch.io: the draft page is ready; press Publish when you want it public.
- Reddit / TwoPlusTwo / CardsChat: answer 2-3 beginner questions a week with a link to the matching guide page
  (`docs/seo/offsite-plan.md` has the list). Claude can draft answers; you post.
- Free poker tool roundups and "awesome" lists: Claude can draft the emails and PRs; you send them.

## 4. Check on a real phone
- Offline full hands: play one full hand online, then turn on airplane mode and start "10 practice hands".
- Tell Claude what felt slow, confusing or wordy in the rewritten lessons.
