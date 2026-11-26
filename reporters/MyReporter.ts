import type { FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import fs from 'fs';
import path from 'path';

type Shot = { name: string; base64: string };
type Row = { project: string; title: string; status: string; duration: number; shots: Shot[] };

// Title lo < > unte HTML break avvakunda
function esc(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

class MyReporter implements Reporter {
  private rows: Row[] = [];

  onTestBegin(test: TestCase) {
    console.log(`START: ${test.title}`);
  }

  onTestEnd(test: TestCase, result: TestResult) {
    console.log(`END: ${test.title} -> ${result.status}`);

    // test.info().attach(...) tho attach chesina screenshots ikkada untayi
    const shots: Shot[] = result.attachments
      .filter((a) => a.contentType === 'image/png' && a.body)
      .map((a) => ({ name: a.name, base64: a.body!.toString('base64') }));

    this.rows.push({
      project: test.parent.project()?.name ?? '',
      title: test.title,
      status: result.status,
      duration: result.duration,
      shots,
    });
  }

  onEnd(result: FullResult) {
    const body = this.rows
      .map((r) => {
        const color = r.status === 'passed' ? 'green' : 'red';
        const images = r.shots
          .map(
            (s, i) =>
              `<figure style="display:inline-block;margin:6px"><figcaption>${i + 1}. ${esc(s.name)}</figcaption>
<img src="data:image/png;base64,${s.base64}" style="max-width:420px;border:1px solid #999"></figure>`
          )
          .join('');
        return `<tr><td>${esc(r.project)}</td><td>${esc(r.title)}</td>
<td style="color:${color}">${r.status}</td><td>${r.duration} ms</td>
<td><details><summary>${r.shots.length} screenshots</summary>${images}</details></td></tr>`;
      })
      .join('');

    const html = `<html><body style="font-family:sans-serif"><h2>My Custom Report (${result.status})</h2>
<table border="1" cellpadding="6" style="border-collapse:collapse">
<tr><th>Browser</th><th>Test</th><th>Status</th><th>Time</th><th>Screenshots</th></tr>${body}</table></body></html>`;

    const dir = path.resolve('custom-report');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'report.html'), html);
  }
}

export default MyReporter;