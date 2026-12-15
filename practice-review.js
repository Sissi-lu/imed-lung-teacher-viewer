/* One asynchronous narrative per submitted evaluation. Rule feedback is always available. */
window.practiceReview = (() => {
 const states = new WeakMap();

 function hasBothParts(review) {
  return ['strengths', 'improvements'].every(key =>
   typeof review?.[key] === 'string' && review[key].trim());
 }

 function eligible(draft) {
  return window.account?.active && !account.review && !exam.active() &&
   window.resultProvider.mode === 'server' && /^\d+$/.test(meta?.caseId) &&
   draft.submitted && draft.evaluation && draft.submittedAt;
 }

 function render(draft) {
  const e = draft.evaluation;
  const board = document.querySelector('#reportContent .blackboard');
  if (!board || exam.active()) return;
  let section = board.querySelector('.practice-narrative');
  if (!section) {
   section = document.createElement('section');
   section.className = 'practice-narrative';
   section.setAttribute('aria-live', 'polite');
   board.querySelector('.board-stats').after(section);
  }
  section.replaceChildren();
  const text = document.createElement('p');
  const review = e.aiReview;
  if (hasBothParts(review)) {
   const title = document.createElement('h3');
   title.textContent = '老师小结';
   section.append(title);
   for (const [label, body] of [['优点', review.strengths], ['不足与改进', review.improvements]]) {
    const heading = document.createElement('strong');
    heading.textContent = label;
    const paragraph = document.createElement('p');
    paragraph.textContent = body;
    section.append(heading, paragraph);
   }
  } else if (eligible(draft)) {
   const state = states.get(e);
   if (state === 'pending') {
    text.textContent = '正在整理老师小结…';
   } else {
    if (state === 'failed') {
     text.textContent = '本次复盘暂时无法生成。';
     const retry = document.createElement('button');
     retry.className = 'quiet';
     retry.textContent = '重试复盘';
     retry.onclick = () => generate(draft);
     section.append(retry);
    } else {
     text.textContent = '正在整理老师小结…';
     queueMicrotask(() => generate(draft));
    }
   }
   if (text.textContent) section.prepend(text);
  }
 }

 async function generate(draft) {
  const e = draft.evaluation;
  if (!eligible(draft) || e.aiReview || states.get(e) === 'pending') return;
  const visit = account.active;
  const request = {caseId:meta.caseId, mode:window.practiceMode, submittedAt:draft.submittedAt};
  const current = () => account.active === visit && !account.review && !busy &&
   meta?.caseId === request.caseId && getDraft() === draft && draft.evaluation === e && draft.submitted;
  states.set(e, 'pending');
  render(draft);
  try {
   // The server reads this account's saved submission, not a browser-supplied prompt.
   await accountSave();
   if (!current()) return;
   const result = await account.request('/api/practice/review', request, {signal:AbortSignal.timeout(40000)});
   if (!current()) return;
   if (!hasBothParts(result)) throw Error('incomplete review');
   e.aiReview = result;
   saveDraft();
  } catch {
   states.set(e, 'failed');
  } finally {
   if (states.get(e) === 'pending') states.delete(e);
   if (current() && teachingBoard) render(draft);
  }
 }
 return {render, generate};
})();
