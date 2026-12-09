const fs = require('node:fs');
const path = require('node:path');

module.exports = process.env.DATA_ROOT
  ? fs.readFileSync(path.join(process.env.DATA_ROOT, 'derived/lung_form_v4/teaching-grading-policy.js'), 'utf8')
  : `const teachingGradingPolicy = {
      positiveSignReference: '有',
      defaultSignReference: '无',
      completionOnlyReferences: new Set(['', '无法判断', '无法评估', '无法可靠评估', '资料不足', '资料不足待评估'])
    };`;
