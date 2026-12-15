---
layout: ../layouts/HomeLayout.astro
---

There is also a [blog](/blog) which contains information about site changes and various articles and notes I've put together.

All of the indexes can also be found in the "Indexes" menu at the top of each page.

## Background

At the start of 2020, I decided to spend more time looking into my family tree. To that end I have been cataloguing details of my family history.

## The creation of this site

Some of the information on this site is deliberately incomplete. I have not included living persons, however, living people may have been referenced in sources.

The rules for deciding if a person has died are:
* Naturally, if there is a death date for the person.
* There is a birth date for the person and that was at least 100 years ago. At this time I think there was only one person in this tree that lived past the age of 100.

In a person's timeline, if a (potentially) living person would have been referenced their name has been replaced with an "X". In some cases it means that the parent of of a person born in the 19th century sometimes appears as "X" because the software has neither a birth or death date, and it assumed they are potentially still alive.

## Can you help?

I am, naturally, looking to fill in the gaps and fix any errors. If you can help, I would very much appreciate it. I am particularly looking for information that connects with what I have already (with accompanying source documents, if possible, so that others who are researching parts of the tree can assess the accuracy and veracity of the information they find here for themselves).

At the bottom of each page there are contact links. You can either [contact me via email at github@colinmackay.scot](mailto:github@colinmackay.scot?subject=Family%20tree%20of%20Colin%20Mackay), or [raise an issue in GitHub](https://github.com/colinangusmackay/family-tree/issues/new?title=Issue%20or%20request%20from%20the%20homepage). The links at the bottom of the page will pre-populate the email subject or GitHub issue with the page you are on. The email link will only work if you have an email client set up for the browser to open.

### Lists of people that I need more information about

List of people with:
* [missing or vague date of birth](/indexes/by-unknown-date-of-birth).

## The Geeky Bit

If you are interested in the software side of it. I am using:
* [MacFamilyTree 10](https://www.syniumsoftware.com/macfamilytree) - To store and catalogue the information on my Mac.
* [MobileFamilyTree 10](https://www.syniumsoftware.com/mobilefamilytree) - To store and catalogue the information on my iPad. Both the iPad and Mac versions are sync'ed.
* [GitKraken](https://www.gitkraken.com) - To move the raw data from FamilyTree to [GitHub.com](https://github.com).
* [Stravaig Gedcom](https://github.com/Stravaig-Projects/Gedcom) - My own rendering software (a work in progress) written in C#.
* [Astro](https://astro.build/) - A Node.js based static site generator that turns the generated Markdown into this site.
* [GitHub Pages](https://pages.github.com/) - To host this site.

If you are interested in the data side. I have a [page of links to various source data sets](/source-data-sets).
