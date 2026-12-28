# USNCOTrivial

Practice for the USNCO Local chemistry olympiad exam. Filter questions by topic, difficulty and year, take past exams or random tests, and keep track of what you've mastered.

## The exams aren't in this repository

The questions are from the U.S. National Chemistry Olympiad (USNCO) Local exams, © American Chemical Society. This project isn't affiliated with or endorsed by ACS. It holds only facts about each question: its exam, number, answer letter, topics, estimated difficulty, and where it sits on the page.

Visitors download the exam PDFs themselves and add them under **Exam PDFs**. The site then cuts each question out of the PDF in the visitor's own browser. Nothing is uploaded. Added PDFs, mastered marks and presets are all kept in that browser.

## Running it

It is a plain static site with no build step. Serve the folder with any web server, for example:

    python3 -m http.server

It needs `https://` or `localhost`, because it uses browser features that are off on plain `http://`.

## Files

| File | What it does |
| --- | --- |
| `questions.json` | One row per question: exam, number, answer, topics, difficulty from 1 (easiest Local) to 10 (hardest IChO) |
| `catalog.json` | Topics, and each competition's exams with links to their PDFs |
| `cuts.json` | Where each question sits in its PDF, in pixels at 200 dpi |
| `library.js` | Reads added PDFs and cuts out the questions |
| `filters.js`, `presets.js`, `practice.js`, `tests.js`, `mastered.js` | The filter panel and each tab |
| `pdf.js` | Writes a test as a PDF with an answer key |
| `pdfjs/` | [PDF.js](https://mozilla.github.io/pdf.js/) by Mozilla, Apache License 2.0 |

Difficulty ratings are estimates made by reading each question. They aren't based on student results.
