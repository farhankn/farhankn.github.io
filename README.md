# farhankn.github.io

Source for <https://farhankn.github.io>: web security tutorials, writeups, a website directory and a blog. Built with Jekyll and the [Mediumish](https://github.com/wowthemesnet/mediumish-theme-jekyll) theme, and hosted on GitHub Pages.

## Add content

| To add | Do this |
|--------|---------|
| Hack The Box machine | Copy `_templates/htb-machine.md` to `_posts/YYYY-MM-DD-name.md` |
| Bug bounty report | Copy `_templates/bug-bounty-report.md` to `_posts/YYYY-MM-DD-name.md` |
| Tutorial | Copy `_templates/tutorial.md` to `_posts/YYYY-MM-DD-name.md` |
| Blog post | Any post with `categories: blog` |
| Website | Add a line to `_data/links.yml` |
| Learning path step | Edit `_data/learning_path.yml` |

GitHub Pages rebuilds the site when you push. A post dated in the future stays hidden until a build after that date.

Front matter worth knowing:

- `categories` decides the section: `tutorials`, `writeups` or `blog`.
- `writeup_type` decides the writeup filter: `htb`, `bugbounty` or `exploit`.
- `cover` is the line of code on the card. Use `image: /assets/images/name.png` to show a picture instead.
- `featured: true` puts a post in the two featured slots on the home page.
- `published: false` hides a post.

If a post contains `{{` or `{%` (template injection payloads, for example), wrap that part in `{% raw %}` and `{% endraw %}`, or Jekyll will try to run it.

## Run it locally

```bash
bundle install
bundle exec jekyll serve
```

Then open <http://localhost:4000>.

## Licence

MIT. The Mediumish theme is by WowThemes.net (`LICENSE-mediumish.txt`). Fonts are under the SIL Open Font License (`assets/fonts`).
