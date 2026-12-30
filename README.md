# farhankn.github.io

Source for <https://farhankn.github.io>: web security tutorials, writeups, a gallery of bookmarks and a blog. Built with Jekyll and the [Mediumish](https://github.com/wowthemesnet/mediumish-theme-jekyll) theme, and hosted on GitHub Pages.

## Add content

| To add | Do this |
|--------|---------|
| Hack The Box machine | Copy `_templates/htb-machine.md` to `_posts/YYYY-MM-DD-name.md` |
| Bug bounty report | Copy `_templates/bug-bounty-report.md` to `_posts/YYYY-MM-DD-name.md` |
| Tutorial | Copy `_templates/tutorial.md` to `_posts/YYYY-MM-DD-name.md` |
| Blog post | Any post with `categories: blog` |
| Bookmark in the gallery | Add a line to `_data/bookmarks.yml` |
| Interview question | Add a heading to a file in `_interview` |
| Job, skill or certificate on the About page | Edit `_data/profile.yml` |
| Learning path step | Edit `_data/learning_path.yml` |

GitHub Pages rebuilds the site when you push. A post dated in the future stays hidden until a build after that date.

Front matter worth knowing:

- `categories` decides the section: `tutorials`, `writeups` or `blog`.
- `writeup_type` decides the writeup filter: `htb`, `bugbounty` or `exploit`.
- `cover` is the line of code on the card. Use `image: /assets/images/name.png` to show a picture instead.
- `featured: true` puts a post in the two featured slots on the home page.
- `published: false` hides a post.

If a post contains `{{` or `{%` (template injection payloads, for example), wrap that part in `{% raw %}` and `{% endraw %}`, or Jekyll will try to run it.

## Interview prep

`/interview/` is built from the Markdown files in `_interview`, one for each topic. Under each question, start a paragraph with `**Headline:**`, `**Depth:**` and `**Follow-up trap:**`. The page uses those words to label, hide and reveal the answer. A topic opens one question at a time, with the full list beside it; “Whole page” shows them all, and so does a browser without JavaScript. `level` in the front matter is the heading level of the questions (2 or 3).

Progress is stored in the reader's browser under the question's heading, so rewording a heading resets that question.

| To add | Do this |
|--------|---------|
| Step-by-step diagram | Describe it in `_data/diagrams.yml`, then put `{% include diagram.html id="name" %}` in the notes |
| List that opens row by row | `_data/explorers.yml` and `{% include explorer.html id="name" %}` |
| Demo | `_data/labs.yml`, a function in `assets/js/interview-labs.js`, and `{% include lab.html id="name" %}` |

## Disclosed reports

`/reports/` is an index of [bugbounty-disclosed-reports](https://github.com/bugbountywithmarco/bugbounty-disclosed-reports) by [@bugbountywithmarco](https://github.com/bugbountywithmarco). `assets/data/reports.json` is the index and `assets/data/reports/` holds the text, which `/reports/read/?id=...` shows as Markdown. The text belongs to the researcher named on it. Keys and tokens that look real are masked.

The reports contain working attack payloads, so the reader shows HTML as text, never loads remote images, and has a Content Security Policy (`csp` in its front matter). Keep all three if you change it. `assets/js/markdown-it.min.js` is [markdown-it](https://github.com/markdown-it/markdown-it) (MIT). Vulnerability types are worked out from the title.

To refresh it when the source repository changes, run these and commit the result:

```bash
git clone --bare --depth 1 https://github.com/bugbountywithmarco/bugbounty-disclosed-reports /tmp/reports.git
python3 _tools/build_reports.py /tmp/reports.git
```

## Run it locally

```bash
bundle install
bundle exec jekyll serve
```

Then open <http://localhost:4000>.

## Licence

MIT. The Mediumish theme is by WowThemes.net (`LICENSE-mediumish.txt`). Fonts are under the SIL Open Font License (`assets/fonts`).
