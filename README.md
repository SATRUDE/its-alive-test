# It's alive!

> **Test version.** Try changes here first. The real workshop is https://github.com/SATRUDE/its-alive.

**Live site:** https://satrude.github.io/its-alive-test/
**Get your part:** https://satrude.github.io/its-alive-test/builder/

Frankenstein & Co. sell spare parts for the modern monster, and they need a website. This whole room is going to build it together, in one go, on GitHub.

Each person styles **one part** of the site (the hero, the price table, the FAQ and so on). You don't write code: you get a file with a little editor in it, make it look the way you like, and send it to GitHub. A robot checks it and adds it to the live site. Thirty people, thirty styles, one gloriously mismatched monster.

Along the way you will do the five things every team on GitHub does every day: make a **branch**, make a **commit**, open a **pull request**, get a **review**, and **merge**.

## What you do

1. **Get your part.** Open https://satrude.github.io/its-alive-test/builder/, type your name and press **Give me a part**. It tells you what you're building and downloads your file.
2. **Open the file.** Double-click it in your Downloads. It opens in your browser with controls on the left and your part on the right.
3. **Make it yours, then Save.** Change the fonts, colours, layout and effects. The words stay the same. Press **Save**. A new copy of the file lands in your Downloads.
4. **Send it.** Press **Copy code and open GitHub** in the editor, paste into the new-file page (https://github.com/SATRUDE/its-alive-test/new/main/uploads) and propose the change. GitHub makes a fork for you if you need one.
5. **Propose changes.** Click **Commit changes** (or **Propose changes**). If GitHub asks, choose **Create a new branch for this commit and start a pull request**. On the next page, click **Create pull request**.

That's it. In about 30 seconds the robot comments on your pull request. If everything is fine it merges it, and your part is on the live site about a minute later. Hover over it to see your name.

If you don't have write access to this project, GitHub makes your own copy of it first (a **fork**). That's normal and it happens by itself.

## What the robot checks

The robot reads your file as plain text. It never runs it.

- Your pull request adds exactly **one new `.html` file** to the `uploads/` folder, and it is under 200 KB.
- It finds the **website part** of the file: everything between `<!-- its-alive:part start -->` and `<!-- its-alive:part end -->`. The editor around it is ignored and never published.
- It works out **which part of the site** it is from the section's class, like `class="c-hero"`.
- The website part has **no scripts**, no `on...=` attributes (like `onclick`), no `javascript:` links, no iframes, images, embeds or forms, and no links that leave the site.
- It loads nothing from the internet except **Google Fonts**.
- Every style rule only reaches **your own section**, so nobody can restyle anyone else's work.

If something is wrong, the robot says what, in plain English, and how to fix it. Nothing breaks and nobody else is affected.

When it passes, the robot merges your pull request, copies your part to `parts/<section>/<your-username>-<commit>.html`, removes the raw upload, and publishes the site.

## Two people, same part?

That's fine, and part of the fun. The site shows one version of each part at a time. Press **Reanimate** at the bottom of the page to shuffle them, or hover a part and press **Next version**.

## For the curious

| Where | What |
| --- | --- |
| `index.html`, `shop/`, `lab/` | The three pages. They are empty shells that fill themselves with everyone's parts. |
| `builder/` | The join page that hands out parts. |
| `assets/deck.js` | Every word on the site. |
| `assets/maker.js`, `assets/editor.js` | The editor that lives inside each downloaded file. |
| `assets/validate.js` | The robot's checklist. |
| `.github/workflows/robot.yml` | The robot: checks, comments, merges. |
| `.github/workflows/publish.yml` | Builds the site and publishes it to GitHub Pages. Only the pages, the shared files and the checked parts are published, never `uploads/`. |
| `tools/check.js` | Check a file on your own computer: `node tools/check.js my-file.html`. |
| `tools/selftest.js` | Makes every part in every layout and checks the robot agrees: `node tools/selftest.js`. |
