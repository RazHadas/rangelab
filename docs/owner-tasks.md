# Owner tasks: things only the owner can do

Claude does everything else. These need the owner's money, accounts or hands. Updated 2026-12-13. rlpoker.org is bought and live.

## 0. Google sign-in: done 2026-12-13 (provider on, rlpoker.org authorized, live)

## 1. Security and automatic deploys
- Recommended, not required: two-factor login for Cloudflare and GitHub (the site, the domain and the code depend on
  them). Cloudflare: My Profile → Authentication → Two-Factor Authentication → scan the QR code with an authenticator
  app on your phone and keep the backup codes somewhere safe.
- Automatic deploy: done 2026-12-13. Cloudflare Workers Builds is connected to the GitHub repo (no secrets in GitHub).
  The "rlpoker org" API token made earlier is not used: delete it in Cloudflare → My Profile → API Tokens.

## 2. Search engines
- Google Search Console: done 2026-12-13 (Domain property `rlpoker.org` in hrazhadas@gmail.com, TXT record, sitemap
  submitted: 76 pages).
- Bing Webmaster Tools: done 2026-12-13 (imported by the owner).

## 3. Posts from your own accounts
- Show HN on Hacker News: draft title and first comment are ready (ask Claude for them).
- itch.io: the draft page is ready; press Publish when you want it public.
- Reddit / TwoPlusTwo / CardsChat: answer 2-3 beginner questions a week with a link to the matching guide page
  (`docs/seo/offsite-plan.md` has the list). Claude can draft answers; you post.
- Free poker tool roundups and "awesome" lists: Claude can draft the emails and PRs; you send them.

## 4. Check on a real phone
- Offline full hands: play one full hand online, then turn on airplane mode and start "10 practice hands".
- Tell Claude what felt slow, confusing or wordy in the rewritten lessons.
