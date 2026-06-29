# SAT Question Bank

This folder contains a standalone interactive study site for an SAT question bank.

## What it does

- Browse questions in a list and a study panel
- Search by wording, topic, skill, or choice text
- Filter by topic, difficulty, and study status
- Mark questions as mastered, review later, or starred
- Add personal notes per question
- Export progress to JSON

## How to add the real question bank

1. Put the PDF in this folder.
2. Run the extractor:

```bash
python tools/extract_pdf_questions.py "path\to\your\sat-question-bank.pdf"
```

3. Open `index.html` in a local web server, or place the generated JSON at `data/questions.json`.

If you want a quick local server:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000/SAT%20interactive/`.

The extractor works best on text-based PDFs. If the PDF is image-only, it will need OCR before extraction.

## JSON format

The app accepts either:

- An array of question objects
- An object with a `questions` array

Each question can include:

- `id`
- `order`
- `section`
- `topic`
- `skill`
- `difficulty`
- `prompt`
- `choices`
- `answer`
- `explanation`
- `page`
- `tags`
- `passage`

`answer` can be a choice letter like `A` or a zero-based index.
