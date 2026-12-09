# Contributing

Thanks for helping improve Awesome Geospatial. This is a curated list: we add
established tools that people already use, not new launches. Please read these
rules before opening a pull request. Pull requests that do not follow them are
closed.

## What belongs here

- **Geospatial tools and resources.** Software, libraries, data and references
  for working with geospatial data: processing, analysis, modelling, storage,
  serving and mapping. A map of one topic, a game, a travel app or a demo page
  is not a geospatial tool.
- **Useful beyond one place.** Tools and datasets that only cover one city,
  region or country are not accepted. The exception is national data or
  software that people worldwide routinely use (for example USGS or Copernicus
  services).
- **Established projects.** The project must have a public history and some
  evidence that others use it. As a rough guide:
  - at least 6 months of public history, with regular commits over that time;
  - signs of use beyond the author: stars, forks, other contributors,
    downloads, citations or a user community;
  - not archived, and still maintained.

  A repository created weeks before the pull request, with a handful of commits
  and no users, will be closed. You are welcome to submit it again once it is
  established.

## SaaS, PaaS and DaaS

Services listed under SaaS, PaaS and DaaS get extra scrutiny, because most
submissions in these sections are self-promotion. A hosted MCP server for a
service follows the same rules as the service. These rules apply to new
entries; services already on the list are reviewed under the removal rules
below.

- **They must be open source.** Link a public repository with the code of the
  service (not just an SDK, a releases page or a marketing site).
- **They must meet the "established" rule above**, judged on that repository
  and on the age of the product. A new domain, a recently re-registered domain
  or an empty repository is a reason to close.
- **No paid listings and no promotional content.** Product pages that require
  an email, sign-up walls, affiliate or tracking links, and blog posts
  advertising a company are not accepted.

## How to add an entry

1. **One project per pull request**, unless the projects are closely related
   (for example a library and its official companion).
2. **Pick the section that fits best.** A project may also appear in the
   section for its programming language (for example Web Map Server and Rust),
   but not in several thematic sections.
3. **Keep alphabetical order** within the section (case-insensitive).
4. **Check for duplicates** before adding, including other sections.
5. **Use the existing format**, on a single line:

   ```markdown
   * [Name](https://link) - Short description.
   ```

   - One `* ` bullet, the name in brackets, the link, ` - ` and the description.
   - The description is one or two plain, factual sentences that end with a
     period. Say what the project does, not how great it is: no marketing
     language, emoji, star counts or claims such as "the best" or "the first".
   - Link the project itself: its repository or official page. No tracking
     parameters, redirects or third-party marketplace pages. The link must work.
   - Do not add extra links to the description, and do not edit other entries
     in the same pull request.
6. **Use a clear title**, for example `Add <Name> to <Section>`, and say in the
   description why the project belongs here.

## Changes to existing entries

Fixes are welcome in their own pull request: dead or hijacked links, moved
repositories, renamed projects and wrong descriptions. Entries are removed when
the link is dead, the project is archived or has been inactive for years, or a
better-maintained project has replaced it.
