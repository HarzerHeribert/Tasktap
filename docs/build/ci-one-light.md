# One required check

`Align52 checks` runs on Ubuntu and requires the planner to succeed and all 12 workers to match its plan. Pages waits for this check and the site artifact. The live Mac install follows publication.

`actionlint .github/workflows/verify-and-publish.yml` (1.7.12) passed. `ruby scripts/workflows-test.rb` passed all 12 tests and 387 assertions, including the five-Mac limit. In temporary workflow copies, the tests rejected each retired name and a second rule job.
