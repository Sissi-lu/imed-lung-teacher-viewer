(() => {
  'use strict';

  const icons = {
    book: '<path d="M12 6c-3-2-7-2-10-1v15c3-1 7-1 10 1m0-15c3-2 7-2 10-1v15c-3-1-7-1-10 1V6Z"/>',
    noise: '<path d="M3 8h3m3-4v3m5-2h3m3 4v3M4 15v3m5-7h3m2 6h3m3 2v2M8 21h2"/>',
    nodule: '<circle cx="12" cy="12" r="7" stroke-dasharray="2 4"/><circle cx="12" cy="12" r="3"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3"/>',
    bubble: '<circle cx="10" cy="13" r="7"/><circle cx="18" cy="5" r="3"/><path d="M6 12c0-2 1-3 3-3"/>',
    other: '<rect x="3" y="3" width="6" height="6" rx="2"/><rect x="15" y="3" width="6" height="6" rx="2"/><rect x="3" y="15" width="6" height="6" rx="2"/><path d="M18 15v6m-3-3h6"/>',
    image: '<rect x="2" y="2" width="20" height="20" rx="4"/><circle cx="8" cy="8" r="2"/><path d="m3 17 6-6 4 4 3-3 6 6"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  };
  const icon = (name, cls = '') => `<svg class="lb-icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.image}</svg>`;
  const tools = window.learningBankTools;
  let imageRoot = 'data/imaging-basics-v3/';
  const topics = [
    { id: 'normal', title: '结构辨识', subtitle: '肺血管、支气管、肺实质与心脏', previewId: 'N13', color: 'mint', icon: 'book' },
    { id: 'lesion', title: '病灶识别', subtitle: '实性、磨玻璃、部分实性与含气空腔', previewId: 'L14', color: 'peach', icon: 'nodule' },
    { id: 'quality', title: '图像质量', subtitle: '肺内噪声、重影伪影与显示窗', previewId: 'Q14', color: 'blue', icon: 'image' },
  ];
  const html = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[character]));
  let bank, loading, loadError = '', storageKey;
  let displayNumbers = {};
  let saved = { answers: {}, viewed: [], optionOrder: {} };
  let storageAvailable = true;
  let page = 'overview', topicId = 'normal', queue = [], position = 0;
  let exampleIndex = 0;
  let selected = null, showAnswer = false, previousScroll = 0, companionHidden = true;
  const app = document.querySelector('.app');
  const companion = document.querySelector('#companion');
  const root = document.createElement('section');
  root.id = 'imagingLearning';
  root.className = 'lb-root';
  root.hidden = true;
  root.setAttribute('aria-label', '基础知识学习');
  document.body.append(root);

  const entry = document.createElement('button');
  entry.type = 'button';
  entry.className = 'lb-tutorial-entry';
  entry.title = '新手教程——基础知识学习';
  entry.setAttribute('aria-label', '新手教程——基础知识学习');
  entry.innerHTML = `${icon('book')}<span>新手教程<span class="lb-entry-subject">基础知识学习</span></span>`;
  const title = document.querySelector('.intro h1');
  title.parentElement.classList.add('lb-workbench-heading');
  title.after(entry);

  let accountLearningRevision=0, learningTimer, learningQueue=Promise.resolve(), learningConflict=false;
  function saveLearning(){
    clearTimeout(learningTimer);if(!bank||learningConflict)return learningQueue;
    const value=JSON.parse(JSON.stringify(saved));learningQueue=learningQueue.catch(()=>{}).then(async()=>{if(learningConflict)return;try{const out=await account.request('/api/progress',{key:'learning:'+bank.version,value,revision:accountLearningRevision});accountLearningRevision=out.revision;storageAvailable=true}catch(e){storageAvailable=false;learningConflict=e.status===409;toast(e.message);if(!learningConflict)queueSave();throw e}});learningQueue.catch(()=>{});return learningQueue;
  }
  function queueSave(){clearTimeout(learningTimer);if(!learningConflict)learningTimer=setTimeout(saveLearning,500)}
  if(window.account)account.flushLearning=saveLearning;
  function persist() {
    try {
      localStorage.setItem(window.account?account.cacheKey(storageKey):storageKey, JSON.stringify(saved));
      if(window.account) queueSave();
      storageAvailable = true;
    } catch {
      storageAvailable = false;
    }
  }

  async function loadBank() {
    if (bank) return;
    if (loading) return loading;
    loadError = '';
    loading = (async () => {
      try {
        await window.resultProvider.ready;
        imageRoot = window.resultProvider.mode === 'server'
          ? '/api/learning/imaging-basics-v3/' : 'data/imaging-basics-v3/';
        const response = await fetch(imageRoot + 'questions.json', { cache: 'no-store' });
        if (!response.ok) throw new Error('题库暂时无法读取，请检查题库数据与服务配置后重试。');
        const nextBank = tools.validate(await response.json());
        if (topics.slice(0,3).some(topic => !nextBank.questions.some(question => question.group === topic.id))) {
          throw new Error('题库缺少学习主题，请检查本地题库文件。');
        }
        for(const q of nextBank.questions){
          const guide=structureGuide[q.id];
          if(guide){
            q.objective=guide[0];
            q.explanation=guide[2];
          }else q.objective=q.prompt;
        }
        nextBank.questions.push(...reportQuestions, ...radsDrills);
        storageKey = 'lung-lab-imaging-basics:' + nextBank.version;
        let stored;
        if(window.account){const progress=await account.request('/api/progress?key='+encodeURIComponent('learning:'+nextBank.version));stored=progress.value;accountLearningRevision=progress.revision;}
        try { if(!window.account)stored = JSON.parse(localStorage.getItem(storageKey)); } catch { /* Use a fresh attempt. */ }
        saved = tools.hydrate(nextBank, stored);
        saved.lastAttempt=stored?.lastAttempt || {};
        bank = nextBank;
        displayNumbers = Object.assign({},...topics.map(t=>tools.createDisplayNumbers(groupQuestions(t.id))));
        queue = [];
        persist();
      } catch (error) {
        loadError = error.message || '题库载入失败，请重试。';
      } finally {
        loading = null;
      }
    })();
    return loading;
  }

  async function openLearning(targetTopicId = '') {
    previousScroll = window.scrollY;
    companionHidden = companion.hidden;
    companion.hidden = true;
    app.hidden = true;
    root.hidden = false;
    page = targetTopicId ? 'detail' : 'overview';
    if (targetTopicId && topics.some(topic => topic.id === targetTopicId)) {
      topicId = targetTopicId;
      chapterIndex = chapterFor(topicId);
      exampleIndex = 0;
    } else {
      page = 'overview';
    }
    const pending = loadBank();
    trackView();
    render();
    await pending;
    if (!root.hidden && page !== 'drills') {
      if (bank && !targetTopicId) chapterIndex = chapterFor(suggestedTopic()?.id || topics[0].id);
      if (bank && targetTopicId && topics.some(topic => topic.id === targetTopicId)
        && !saved.viewed.includes(targetTopicId)) { saved.viewed.push(targetTopicId); persist(); }
      render();
      trackView(true);
    }
  }
  entry.onclick = () => openLearning();
  // Store navigation only. Answers remain in the existing per-account learning progress.
  function trackView(replace=false) {
    window.rounds?.trackLesson({page,drill,topicId,chapterIndex,exampleIndex,position,showAnswer,
      questions:page==='practice'?queue.map(q=>q.id):[]},replace);
  }
  function restoreView(view) {
    if(!bank && !['drills','overview'].includes(view.page))return;
    root.querySelector('dialog[open]')?.close();
    ({page,drill,topicId,chapterIndex,exampleIndex,position,showAnswer}=view);
    resetSegmentExample();
    if(page==='practice'){
      queue=view.questions.map(id=>bank.questions.find(q=>q.id===id));
      if(!queue[position])page='detail';
    }
    render();
  }
  window.imagingLearning = { openTopic: openLearning, startDrill, restoreView, closeView:returnToWork };

  let drill = null;
  function startDrill(field='modules') {
    // Direct links from a case keep its workbench and scroll position intact.
    const fromCase = root.hidden;
    if (fromCase) {
      previousScroll = window.scrollY;
      companionHidden = companion.hidden;
      companion.hidden = true;
      app.hidden = true;
      root.hidden = false;
    }
    page = 'drills';
    changeDrill({field, index:null, fromCase});
  }

  function changeDrill(next, replace=false) {
    drill = next;
    trackView(replace);
    render();
  }

  function returnToWork() {
    if(window.account)saveLearning().catch(()=>{});
    root.querySelector('dialog[open]')?.close();
    root.hidden = true;
    if(window.rounds?.returnFromLearning())return;
    app.hidden = false;
    companion.hidden = companionHidden;
    window.scrollTo(0, previousScroll);
    if(entry.getClientRects().length) entry.focus({ preventScroll: true });
  }

  function groupQuestions(id) {
    const questions = bank.questions.filter(question => question.group === id);
    if (id === 'report-topic-8') questions.sort((a,b) => Number(Boolean(b.caseFacts)) - Number(Boolean(a.caseFacts)));
    return questions;
  }

  function orderedOptions(question) {
    return saved.optionOrder[question.id].map(id => question.options.find(option => option.id === id));
  }

  function optionText(question, id) {
    return question.options.find(option => option.id === id)?.text || '尚未作答';
  }

  // Each exported panel is mapped back to its source physical aspect ratio.
  // This restores the display geometry without generating or changing CT content.
  function studyImage(question, answer = false, compact = false) {
    if (question.caseFacts) return `<div class="lb-case-ct">${compareImages(question.comparison)}</div>`;
    if (question.casePanel) {
      const [x,y,w,h]=question.casePanel;
      return `<figure class="lb-source-panel"><figcaption>轴位 CT · 黄色箭头为本例目标</figcaption><div class="lb-panel-crop" style="aspect-ratio:${w}/${h}"><img alt="黄色箭头指向目标结节" src="assets/segment-case.gif" style="width:${567/w*100}%;height:${432/h*100}%;left:${-x/w*100}%;top:${-y/h*100}%"></div></figure>`;
    }
    if (question.branchLesson) return segmentViewer();
    if (Array.isArray(question.comparison)) return compareImages(question.comparison);
    if (question.atlas) return question.measurement ? measurementDemo(question.atlas[0]) : atlasImage(question.atlas, compact);
    if (question.figure) {
      return atlasImage([Number(question.figure)],compact) + (answer ? `<p class="lb-image-footer">${html(question.caption)}</p>` : '');
    }
    const path = imageRoot + (answer ? question.answerImage : question.image);
    const labels = question.panelLabels || (question.comparison ? ['左图', '右图'] : ['定位图', '局部放大']);
    const panels = question.panels.map((panel, index) => {
      const [left, top, right, bottom] = panel.bounds;
      const width = right - left, height = bottom - top;
      const imageStyle = `width:${question.imageSize[0] / width * 100}%;height:${question.imageSize[1] / height * 100}%;left:${-left / width * 100}%;top:${-top / height * 100}%`;
      return `<figure class="lb-source-panel">
        <figcaption>${html(labels[index])}</figcaption>
        <div class="lb-panel-crop" style="aspect-ratio:${panel.aspect}">
          <img src="${html(path)}" alt="${displayNumbers[question.id]} ${html(labels[index])}${answer ? '答案图' : '题图'}" style="${imageStyle}" decoding="async">
          ${answer && !compact ? guideOverlay(question.id,index) : ''}
          <span class="lb-image-error"  hidden>图像载入失败，请刷新重试。</span>
        </div>
      </figure>`;
    }).join('');
    return `<div class="lb-source-image ${compact ? 'lb-source-compact' : ''} ${question.panels.length === 1 ? 'lb-source-single' : ''}">${panels}${question.imagePlaceholder ? '<span class="lb-placeholder-label">占位图片 · 待替换</span>' : ''}</div>`;
  }

  function imageNote(question, annotated = false) {
    if (annotated && structureGuide[question.id]) return '黄框标出观察区域。'+(question.id==='N01'?'<label><input type="checkbox" data-direction checked> 显示观察方向</label>':'');
    if (question.imageNote) return html(question.imageNote);
    const note = question.comparison ? '左右图为同一区域的不同显示窗' : annotated ? '对照标记位置，观察目标的形态和周围结构。' : '蓝色箭头用于定位';
    return note;
  }

  function imageCredit(question) {
    if (question.anatomySource) return `<p>根据 Mets 等的肺段解剖教程编写，分支示意为本站绘制。<a href="${segmentTutorial}#anatomy-bronchi-on-ct" target="_blank" rel="noopener">对照连续支气管 CT</a> · <a href="${segmentTutorial}#anatomy-lungsegments-on-ct" target="_blank" rel="noopener">对照彩色肺段 CT</a></p>`;
    const credit = question.citation;
    if (!credit) return '';
    return `<details class="lb-credit"><summary>图片来源与许可</summary><p>${html(credit.author)}</p><p><a href="${html(credit.source)}" target="_blank" rel="noopener noreferrer">原始来源 ↗</a> · <a href="${html(credit.licenseUrl)}" target="_blank" rel="noopener noreferrer">${html(credit.license)}</a></p><p>${html(credit.changes)}</p></details>`;
  }

  const reportLessons = [
    ['结节数量与目标', '数目', '连续翻阅切片，确认相邻层面的影像是否属于同一个结节。先记录肺内结节数量，再明确后续字段描述的目标。', '同一个病灶连续出现在三张切片上，应该计几个？', '计一个。切片数不能代替病灶数。'],
    ['肺叶与肺段', '肺叶、肺段', '先核对患者侧别，再沿叶间裂判断肺叶。结合相邻层面和支气管走行判断肺段。', '能确定在右上叶，但肺段看不清，怎么填？', '填写右上叶，肺段保留待确认。'],
    ['结节径线', '长径、短径、上下径', '长径和垂直短径描述同一平面内的尺寸，单位为毫米。上下径描述头脚方向的范围，可结合冠状或矢状重建评估。', '在轴位画了两条相互垂直的线，可以直接填上下径吗？', '这两条线描述轴位尺寸。需要额外评估头脚方向的范围。'],
    ['密度类型', '密度', '在肺窗连续观察，比较结节内是否还能看到原有血管或支气管，以及是否存在遮蔽这些结构的实性成分。', '结节同时有磨玻璃区和明确实性区，选哪项？', '选部分实性。纯磨玻璃结节没有明确实性成分。'],
    ['形态与边界', '形态、边界', '形态描述整体轮廓，边界描述结节和周围组织之间的分界。翻阅连续切片后分别填写。', '轮廓整体类圆，但与周围肺组织的分界模糊，怎么填？', '形态选类圆形，边界选模糊。'],
    ['分叶与毛刺', '分叶、毛刺', '分叶看轮廓是否有弧形凸起和其间的凹陷。毛刺看是否有从边缘向外伸出的细线影，并沿连续层面与血管走行区分。', '轮廓有多个弧形凸起，但未见向外伸出的细线，如何记录？', '按所见填写有分叶。毛刺独立观察后再填写。'],
    ['邻近征象', '邻近征象', '分别观察胸膜是否接触或被牵拉、邻近血管是否向病灶聚拢，以及病灶内部是否可见含气支气管。', '结节接触胸膜，但胸膜没有向结节方向牵拉，应该勾什么？', '勾选贴邻胸膜。胸膜牵拉需要独立的影像依据。'],
    ['增强与既往对比', '强化、既往对比', '先检查是否有增强序列与可比较的既往片。对比时确认是同一结节，并留意层厚和测量方式是否可比。', '只有本次平扫，也没有既往片，怎么填？', '强化可填未行增强，既往对比可填无既往片可供比较。'],
    ['Lung-RADS 分类', '密度、尺寸与检查时相', '按项目医生模板指定的分类规则，核对结节类型、尺寸和既往变化，以及该规则要求的其他信息。', '分类所需的关键信息缺失，模板里有“资料不足待评估”，应该怎么填？', '选择资料不足待评估，并明确缺少哪些信息。']
  ];

  const figureEvidence = {
    1:'原文定位于左下叶。看椭圆形轮廓和病灶与肺实质的分界。',
    2:'A、B 是同一患者不同位置的结节，分别展示纯磨玻璃与部分实性表现。',
    5:'A、B 是同一结节的前后两次检查，用来比较随访变化。',
    6:'右下叶圆形实性结节，边界清楚。图中没有毫米测量线。',
    7:'观察结节外缘多个弧形隆起之间的凹陷。',
    8:'同一结节的肺窗和纵隔窗。窗设置改变亮度，这两幅图不构成增强前后对照。',
    10:'原文定位于右上叶。观察边缘切迹与毛刺，图中没有完整段支气管追踪序列。',
    11:'注意从结节边缘向外放射的细线。',
    19:'结节中央有含气空洞，观察空洞与周围实性组织的密度差异。',
    20:'结节旁的叶间裂向病灶方向牵拉。',
    21:'纵隔窗可见胸膜端脂肪向病灶方向呈三角形延伸。',
    23:'观察支气管通向病灶后突然截断。'
  };
  const anatomyGuide = `<div class="lb-knowledge-row"><div><h3>从肺叶找到肺段</h3>
    <ol><li>先看 R/L 方向标识，从肺门连续翻片找叶间裂。右肺水平裂分上、中叶，右斜裂将下叶与上、中叶分开；左斜裂分上、下叶。</li>
    <li>肺裂不完整时，沿主支气管追到叶支气管，再看哪一支通向病灶所在区域。用冠状位或矢状位复核空间关系。</li>
    <li>确定肺叶后，追踪段支气管。例如右上叶 B1、B2、B3 分别通向尖段、后段、前段。下叶 B6 通向上段，其余基底段支气管继续向下分支。</li>
    <li>在相邻层面持续确认病灶与该分支的关系。只有局部图、无法追踪时，填写有依据的肺叶并注明肺段待确认。</li></ol>
    <a href="https://radiologyassistant.nl/chest/lung-anatomy/lung-segments" target="_blank" rel="noopener">对照连续 CT 与彩色肺段解剖图 ↗</a></div></div>`;
  const reportSource = 'https://link.springer.com/article/10.1007/s13244-017-0581-2';
  const reportItems = [
  [
    "2",
    "图 A 和 B 展示同一患者不同位置的两个病灶。这两个目标应怎样计数？",
    "分别记录两个目标",
    "合并记为一个目标",
    "原图展示的是两个不同位置的结节。相邻切片上同一个结节的重复显示才应合并计数。"
  ],
  [
    "5",
    "A、B 分别来自两次随访，应怎样计数？",
    "按每次检查分别计数",
    "将两图相加",
    "同一病灶随时间变化不构成多发。"
  ],
  [
    "2",
    "确认多发前应查看什么？",
    "全肺连续切片",
    "仅当前截图",
    "局部截图可能遗漏其他结节。"
  ],
  [
    "1",
    "假设完整检查发现多个结节，报告指定描述其中一个，长短径应怎样选择？",
    "两条径线对应同一目标",
    "各取不同结节的最大值",
    "测量值需能追溯至同一病灶。"
  ],
  [
    "2",
    "若另一个圆形密度影疑似血管断面，怎样验证？",
    "连续追踪是否延续为血管",
    "只看圆形外观",
    "血管横断面也可呈圆形。"
  ],
  [
    "1",
    "打开包含方向标识的完整 CT，判断患者左右应依据什么？",
    "影像方向标识",
    "屏幕左右",
    "显示方向可能改变。"
  ],
  [
    "20",
    "图中叶间裂向结节方向牵拉。定位肺叶时，应连续追踪哪种结构？",
    "叶间裂",
    "肋骨编号",
    "叶间裂是相邻肺叶的分界。右肺水平裂分隔上叶与中叶，斜裂分隔下叶与上、中叶；左肺斜裂分隔上、下叶。"
  ],
  [
    "10",
    "原文定位为右上叶。若要进一步判断肺段，需要补看什么？",
    "通向病灶区域的段支气管",
    "单张图上的结节直径",
    "从右上叶支气管向外追踪。B1 向尖部、B2 向后、B3 向前，分别对应尖段、后段、前段。局部截图不足以追踪完整分支。"
  ],
  [
    "1",
    "图中病例已知左下叶，局部截图不足以确认肺段，如何填写？",
    "记录左下叶，肺段待确认",
    "猜测最常见肺段",
    "先确认肺叶，然后沿同叶支气管树逐层追踪。左上叶含舌段，左肺没有中叶；勿因病灶靠前就填写右中叶或左舌段。"
  ],
  [
    "10",
    "单层看不清肺裂时下一步是什么？",
    "连续翻片结合重建",
    "按图像上下二分肺叶",
    "从肺门开始连续翻片，在冠状位或矢状位复核裂面。下叶上段 S6 也可出现在较高层面，因此不能按图像高度机械分叶。"
  ],
  [
    "1",
    "在同一轴位层面，短径与长径应怎样放置？",
    "相互垂直",
    "相互平行",
    "短径描述垂直方向的宽度。"
  ],
  [
    "6",
    "填写上下径需要哪种信息？",
    "头脚方向范围",
    "轴位短径",
    "同一轴位的两条线都在横断面内。"
  ],
  [
    "1",
    "图片放大后，病灶实际毫米数怎样变化？",
    "不变",
    "随放大倍数增加",
    "显示缩放不改变物理尺寸。"
  ],
  [
    "6",
    "已测长径 8 mm、短径 6 mm，长径字段填什么？",
    "8 mm",
    "7 mm",
    "报告此处要求单独填写长径。"
  ],
  [
    "5",
    "比较两次径线应优先保证什么？",
    "目标与测量方法一致",
    "各挑看起来最大的数字",
    "层面和测量方法差异会影响比较。"
  ],
  [
    "2",
    "A 图磨玻璃区仍能辨认血管，无明确实性成分，应选？",
    "纯磨玻璃",
    "实性",
    "磨玻璃密度仍保留内部结构轮廓。"
  ],
  [
    "2",
    "B 图同时有磨玻璃区和实性区，应选？",
    "部分实性",
    "纯磨玻璃",
    "两种成分同时存在。"
  ],
  [
    "6",
    "均匀软组织密度遮蔽内部肺纹理，更符合什么？",
    "实性",
    "纯磨玻璃",
    "实性成分可遮蔽原肺结构。"
  ],
  [
    "19",
    "图中病灶中心接近空气密度，优先辨认什么？",
    "空洞",
    "纯磨玻璃成分",
    "含气空腔与磨玻璃密度不同。"
  ],
  [
    "2",
    "疑似实性小点可能是穿行血管，应怎样确认？",
    "连续层面追踪",
    "直接判部分实性",
    "血管也会形成点状高密度。"
  ],
  [
    "1",
    "椭圆轮廓描述的是哪个字段？",
    "形态",
    "边界",
    "形态描述整体外形。"
  ],
  [
    "6",
    "能清楚区分病灶与周围肺组织，边界选什么？",
    "清楚",
    "模糊",
    "判断依据是界面可辨程度。"
  ],
  [
    "8",
    "轮廓有分叶，是否仍可边界清楚？",
    "可以",
    "不可以",
    "轮廓起伏与界面清晰度分别观察。"
  ],
  [
    "1",
    "类圆形病灶同时边界模糊，如何记录？",
    "两项分别填写",
    "只记一项",
    "两种描述反映不同特征。"
  ],
  [
    "20",
    "一侧边缘显示不清时如何复核？",
    "结合相邻层面观察",
    "用另一侧边缘替代",
    "局部界面可能受层面影响。"
  ],
  [
    "7",
    "外缘多个弧形隆起之间有凹陷，更符合什么？",
    "分叶",
    "毛刺",
    "分叶表现为轮廓起伏。"
  ],
  [
    "11",
    "边缘细线向肺野放射，更符合什么？",
    "毛刺",
    "光滑边缘",
    "注意从病灶表面伸出的细线。"
  ],
  [
    "10",
    "同一结节可同时有切迹与毛刺吗？",
    "可以",
    "两者互斥",
    "局部轮廓与向外伸出的线影分别观察。"
  ],
  [
    "11",
    "细线影与血管难区分时应怎么做？",
    "沿相邻层面追踪",
    "全部记为毛刺",
    "血管延续性有助于辨认。"
  ],
  [
    "7",
    "仅发现分叶时，毛刺字段怎么处理？",
    "单独观察后填写",
    "自动填写有",
    "一个征象不能代替另一项判断。"
  ],
  [
    "20",
    "邻近叶间裂被拉向病灶，提示哪项？",
    "胸膜牵拉",
    "空气支气管征",
    "注意叶间裂的位移与形状。"
  ],
  [
    "21",
    "仅贴近胸膜即可确定牵拉吗？",
    "还需观察形变",
    "可以直接确定",
    "接触描述位置，牵拉需要形态依据。"
  ],
  [
    "24",
    "病灶内出现分支状含气管道，应观察哪项？",
    "空气支气管征",
    "胸膜牵拉",
    "注意含气支气管的管状分支形态。"
  ],
  [
    "20",
    "评价血管集束应看什么？",
    "血管是否向病灶聚拢",
    "病灶是否贴胸膜",
    "判断对象是邻近血管的走行。"
  ],
  [
    "21",
    "同时确认贴邻和牵拉时如何记录？",
    "多选已确认征象",
    "只能选其中一个",
    "邻近征象允许多选。"
  ],
  [
    "5",
    "A、B 为不同时间的同一病灶，先核对什么？",
    "检查日期及目标位置",
    "图片排列左右",
    "比较应保证对应同一目标。"
  ],
  [
    "8",
    "同一次检查切换显示窗，能证明强化吗？",
    "不能",
    "可以",
    "窗设置改变显示亮度。"
  ],
  [
    "5",
    "无既往片时，既往对比应填什么？",
    "无既往片可供比较",
    "稳定",
    "稳定需要有可比较检查。"
  ],
  [
    "8",
    "仅提供平扫，强化项选什么？",
    "未行增强",
    "无明确强化",
    "检查是否实施与强化结果是不同信息。"
  ],
  [
    "5",
    "两次检查大小稍有差异，应先复核什么？",
    "层厚与测量层面",
    "显示器尺寸",
    "测量条件不同可能造成表观差异。"
  ],
  [
    "2",
    "开始分类前先明确什么？",
    "采用的模板及适用条件",
    "图片文件名",
    "不同分类体系有各自规则。"
  ],
  [
    "2",
    "判断部分实性结节时应分别关注什么？",
    "整体与实性成分",
    "只记录周围肺野",
    "结节类型和成分影响后续评估。"
  ],
  [
    "5",
    "分类条目要求判断增长时需要什么？",
    "可比较的既往检查",
    "单张放大图",
    "时间变化需要前后对照。"
  ],
  [
    "7",
    "仅凭分叶能直接指定分类等级吗？",
    "需要核对完整条件",
    "可以直接定级",
    "单一形态征象不足以替代分类规则。"
  ],
  [
    "2",
    "关键资料缺失时怎么填？",
    "资料不足待评估并注明原因",
    "猜测最接近的等级",
    "明确缺失条件便于后续补充。"
  ]
];
  // Each pair is a guided visual comparison, independent of the five assessment prompts.
  const atlasFiles = {"1": ["gif", 256], "2": ["gif", 515], "3": ["gif", 256], "4": ["gif", 515], "5": ["gif", 515], "6": ["jpg", 257], "7": ["jpg", 256], "8": ["gif", 514], "9": ["jpg", 256], "10": ["jpg", 256], "11": ["jpg", 256], "12": ["gif", 773], "13": ["gif", 772], "14": ["jpg", 256], "15": ["gif", 256], "16": ["gif", 513], "17": ["gif", 515], "18": ["jpg", 256], "19": ["jpg", 256], "20": ["jpg", 256], "21": ["jpg", 256], "22": ["gif", 514], "23": ["gif", 256], "24": ["jpg", 256], "25": ["jpg", 256], "26": ["gif", 256], "27": ["gif", 513], "28": ["gif", 514]};
  const covers = [[13,72,84],[15,105,98],[6,94,208],[3,87,218],[9,253,83],[10,53,108],[21,42,145],[16,136,60],[17,93,161]];
  function measurementDemo(number) {
    const examples = {
      4: [{box:'17 44 44 42',long:[34,59,40,66],short:[35,65,41,60],title:'图 A · 三角形结节外缘'}, {box:'30 396 46 44', long:[45,420,57,413], short:[50,412,54,419], title:'图 B · 沿结节外缘量长径与短径'}],
      19:{box:'220 181 49 47', long:[238,199,252,209], short:[247,197,242,210], title:'空洞结节 · 两条线均以病灶外缘为端点'}
    };
    const demo=examples[number];
    if (!demo) return '';
    const [extension,height]=atlasFiles[number];
    const line=([x1,y1,x2,y2],color)=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="1"/><circle cx="${x1}" cy="${y1}" r="1" fill="${color}"/><circle cx="${x2}" cy="${y2}" r="1" fill="${color}"/>`;
    return `<div class="lb-diameter-pairs">${[demo].flat().map(demo=>`<figure class="lb-measure-demo"><figcaption><strong>${demo.title}</strong></figcaption>
      <svg viewBox="${demo.box}" role="img" aria-label="${demo.title}，金色为长径，青色为垂直短径">
        <image href="assets/report-ct-${number}.${extension}" width="307" height="${height}"/>
        ${line(demo.long,'#ffd459')}${line(demo.short,'#6ef8f3')}
      </svg></figure>`).join('')}</div>`;
  }
  function measurementGuide() {
    return `<div class="lb-diameter-guide"><ol><li>金线示范长径：在最大截面沿病灶外缘寻找相隔最远的两点。</li>
      <li>青线示范短径：在同一截面沿垂直于长径的方向，从一侧外缘量到另一侧外缘。</li>
      <li>上下径看头脚方向：在冠状位或矢状位找到病灶最高点和最低点，再用标尺测量。</li></ol>
      <p>标线示意端点和方向。练习填写毫米值时，请在有标尺的原始 CT 上测量。</p></div>`;
  }
  function atlasImage([number,x,y], compact) {
    const [extension,height] = atlasFiles[number];
    const path = `assets/report-ct-${number}.${extension}`;
    const panels = compact
      ? [[Math.min(51,Math.max(0,x-128)),0,256,256,'定位图'],[Math.min(219,Math.max(0,x-44)),Math.min(168,Math.max(0,y-44)),88,88,'局部放大']]
      : Array.from({length:Math.round(height/256)},(_,i)=>[0,Math.round(i*height/Math.round(height/256)),307,256,'原图 '+number+(height>300?' · '+String.fromCharCode(65+i):'')]);
    const views=panels.map(([left,top,w,h,label])=>{
      const style=`width:${307/w*100}%;height:${height/h*100}%;left:${-left/w*100}%;top:${-top/h*100}%`;
      const picture=`<img src="${path}" alt="${label}" style="${style}">`;
      const frame=compact ? `<div class="lb-panel-crop" style="aspect-ratio:${w}/${h}">${picture}</div>` :
        `<button type="button" class="lb-panel-crop lb-inspect" data-panel-top="${top}" data-height="${height}" aria-label="放大${label}，键盘操作放大中央区域" style="aspect-ratio:${w}/${h}">${picture}</button>`;
      return `<figure class="lb-source-panel"><figcaption>${label}</figcaption>${frame}</figure>`;
    }).join('');
    return `<div class="lb-atlas-detail"><div class="lb-source-image ${compact?'lb-source-compact':''} ${panels.length===1?'lb-source-single':''}">${views}</div>${compact?'':'<p class="lb-image-footer">点选图中想细看的位置，在下方查看局部放大。</p><div class="lb-inspect-result" hidden></div>'}</div>`;
  }
  root.addEventListener('click',event=>{
    const panel=event.target.closest('.lb-inspect');
    if (!panel)return;
    const rect=panel.getBoundingClientRect();
    const x=event.detail?(event.clientX-rect.left)/rect.width:0.5;
    const y=event.detail?(event.clientY-rect.top)/rect.height:0.5;
    const left=Math.max(0,Math.min(211,x*307-48));
    const top=Number(panel.dataset.panelTop)+Math.max(0,Math.min(160,y*256-48));
    const result=panel.closest('.lb-atlas-detail').querySelector('.lb-inspect-result');
    result.hidden=false;
    result.innerHTML=`<figure class="lb-source-panel"><figcaption>所选位置 · 局部放大</figcaption><div class="lb-panel-crop" style="aspect-ratio:1"><img src="${panel.querySelector('img').getAttribute('src')}" alt="选中区域的原始像素放大" style="width:${307/96*100}%;height:${Number(panel.dataset.height)/96*100}%;left:${-left/96*100}%;top:${-top/96*100}%"></div></figure>`;
  });
  const atlasLessons = [
    [[2,'从两个位置确认两个目标','先找 A 和 B 中圈出的病灶，再分别记录位置。原文说明它们位于不同部位。单靠面板数无法判断结节数。'],[12,'多发时如何选定描述对象','逐个辨认 A、B、C 中的三个目标，再选一个持续描述。测量和形态字段都应归属于选中的同一病灶。']],
    [[1,'定位左下叶','先用原文标注确认侧别，找到左下叶椭圆形结节。回到完整影像时从肺门沿叶支气管追向病灶，结合裂面验证。'],[22,'先确定左肺尖，再核实肺段','认出 A、B 是同一病灶的不同窗。原文定位于左肺尖；再用下方连续解剖图追踪段支气管，练习区分“位置靠上”和“所属肺段”。']],
    [[4,'为非圆形结节寻找测量方向','A、B 是不同病例。先在右侧各图认出三角形病灶。金线连接外缘两端，青线在同层垂直量取宽度。A 图不要把旁边胸壁算进去；B 图不要把原图的白圈当作病灶外缘。'],[19,'空洞结节量哪条边','先分清中央空洞的内缘与整个病灶的外缘。描述整个结节的径线时应围绕外轮廓；实际毫米数要回到有标尺的原始序列测量。']],
    [[18,'认识结节内的空气','先在实性病灶内找到中央低密度空洞，再沿空洞壁观察。空洞与磨玻璃成分的观察依据不同。'],[14,'从低密度区想到需要的证据','纵隔窗可见结节内密度较低的区域。原文结合 CT 值辨认脂肪；截图只够观察相对亮暗，不能读出可靠 HU 数值。']],
    [[7,'沿轮廓辨认分叶','沿结节外缘走一圈，寻找相邻弧形隆起间的凹陷。分别记录轮廓形状和边界是否容易辨认。'],[8,'切换窗设置后再看边缘','先在 A 图描出分叶轮廓，再对照 B 图观察内部。两个面板是不同窗设置下的同一病灶。']],
    [[11,'识别向外的毛刺','先找病灶主体，再从边缘向外追细线。完整 CT 上应连续翻片，排查穿过病灶的血管。'],[25,'区分外缘毛刺与内部透亮区','先观察从边缘伸出的线影，再回到病灶中央寻找小透亮区。写报告时将外缘与内部特征分开描述。']],
    [[20,'观察邻近裂面的变形','从病灶移向附近叶间裂，追踪裂面是否向病灶方向偏移。描述牵拉需要观察形变。'],[28,'追踪邻近血管','先在 A 找目标，再看 B 的最大密度投影图追踪向病灶聚拢的血管。写下你观察到的空间关系。']],
    [[5,'先把两次检查配对','A、B 为同一目标的前后检查。先核对部位，再比较大小；判断变化需要可比较的层面与测量方法。'],[27,'对比同一位置的形态变化','按原图顺序对照两幅影像，关注含气部分与周围软组织。随访时除了尺寸，也要描述形态变化。']],
    [[6,'跟着算：实性结节量出 9 × 7 mm，属于哪一类？','首次筛查发现一个普通实性结节。题设长径 9.0 mm，垂直短径 7.0 mm。','平均径为 (9.0 + 7.0) ÷ 2 = 8.0 mm。','4A 类。基线普通实性结节的平均径从 8 mm 起进入 4A，恰好 8 mm 也算。'],
     [2,'自己判：部分实性结节应该看哪个尺寸？','先看图 B，找出淡影里较密的实性成分。题设为首次筛查，整体平均径 12 mm，实性成分平均径 5 mm。','本例应归入 3 类还是 4A 类？先给出你的选择，再核对理由。','3 类。先确认整体已达到 6 mm，再看实性成分。它只有 5 mm，尚未达到 4A 要求的 6 mm。']]
  ];
  const segmentTutorial = 'https://radiologyassistant.nl/chest/lung-anatomy/lung-segments';
  const bronchialExamples = [
    ['右上叶','分辨尖、后、前三个方向',['B1 → S1 尖段','B2 → S2 后段','B3 → S3 前段'],1,'从右主支气管找到上叶支气管，在连续层面辨认向尖部、后方和前方走行的分支。'],
    ['右中叶','区分外侧段和内侧段',['B4 → S4 外侧段','B5 → S5 内侧段'],0,'从右侧中间支气管找到中叶开口。向外侧和内侧分别追踪，观察病灶与哪支相邻。'],
    ['右下叶','先分出上段，再辨基底段',['B6 → S6 上段','B7 → S7 内基底段','B8 → S8 前基底段','B9 → S9 外基底段','B10 → S10 后基底段'],0,'先追踪向后走行的 B6，再观察基底段支气管的分支。位置较高的病灶仍可能属于下叶上段。'],
    ['左上叶','识别尖后段与舌段',['B1+2 → S1+2 尖后段','B3 → S3 前段','B4 → S4 上舌段','B5 → S5 下舌段'],2,'先辨认上部支与舌支，再区分上舌段和下舌段。舌段属于左上叶。'],
    ['左下叶','沿基底支辨认前、外、后',['B6 → S6 上段','B8 → S8 前基底段','B9 → S9 外基底段','B10 → S10 后基底段'],3,'按本教程的编号追踪 B8、B9、B10。左前基底区在部分文献中合称前内基底段 S7+8，记录时核对使用的命名。']
  ];
  const segmentLabels = [[["右上叶·尖段",229,455,62,60],["左上叶·尖后段",538,455,142,60]],[["右上叶·尖段",221,448,62,60],["左上叶·尖后段",538,455,142,60]],[["右上叶·尖段",202,420,62,60],["左上叶·尖后段",594,439,142,60]],[["右上叶·尖段",180,411,62,60],["左上叶·尖后段",655,441,142,60],["左上叶·前段",557,300,82,60]],[["右上叶·尖段",149,408,62,60],["左上叶·尖后段",667,441,142,60],["右上叶·前段",270,279,83,60],["左上叶·前段",627,283,82,60],["左下叶·上段",588,630,91,62]],[["右上叶·尖段",121,406,62,60],["左上叶·尖后段",677,441,142,60],["右上叶·前段",249,252,83,60],["左上叶·前段",612,251,82,60],["左下叶·上段",588,630,91,62],["斜裂",743,831,147,33]],[["右上叶·尖段",107,406,62,60],["左上叶·尖后段",687,441,142,60],["右上叶·前段",208,231,83,60],["左上叶·前段",636,235,82,60],["右上叶·后段",153,548,92,61],["右下叶·上段",266,624,82,28],["左下叶·上段",621,608,91,62],["斜裂",743,831,147,33]],[["左上叶·尖后段",678,429,142,60],["右上叶·前段",218,228,83,60],["左上叶·前段",621,202,82,60],["右上叶·后段",100,461,92,61],["右下叶·上段",266,636,82,28],["左下叶·上段",628,631,91,62],["斜裂",743,831,147,33]],[["左上叶·尖后段",678,429,142,60],["右上叶·前段",198,208,83,60],["左上叶·前段",621,202,82,60],["右上叶·后段",90,461,92,61],["右下叶·上段",266,618,82,28],["左下叶·上段",620,636,91,62]],[["左上叶·尖后段",678,429,142,60],["右上叶·前段",188,206,83,60],["左上叶·前段",621,202,82,60],["右上叶·后段",86,464,92,61],["右下叶·上段",240,634,82,28],["左下叶·上段",628,645,91,62]],[["左上叶·尖后段",678,451,142,60],["右上叶·前段",218,228,83,60],["左上叶·前段",621,202,82,60],["右上叶·后段",100,461,92,61],["右下叶·上段",230,639,82,28],["左下叶·上段",620,659,91,62]],[["右上叶·前段",218,228,83,60],["左上叶·前段",621,202,82,60],["右上叶·后段",182,439,92,61],["右下叶·上段",230,639,82,28],["左下叶·上段",620,655,91,62],["右中叶·外侧段",75,397,68,61],["左上叶·上舌段",763,416,94,73]],[["右上叶·前段",270,170,83,60],["左上叶·前段",621,202,82,60],["右上叶·后段",93,466,92,61],["右下叶·上段",219,648,88,62],["左下叶·上段",604,663,91,62],["右中叶·内侧段",142,218,74,60],["右中叶·外侧段",78,312,68,61],["左上叶·上舌段",740,381,94,73]],[["右上叶·前段",321,123,83,60],["左上叶·前段",626,132,82,60],["右上叶·后段",56,455,92,61],["右下叶·上段",219,648,88,62],["左下叶·上段",604,663,91,62],["右中叶·内侧段",179,153,74,60],["右中叶·外侧段",83,282,68,61],["左上叶·下舌段",641,396,80,64],["右下叶·前基底段",96,558,85,62],["左下叶·前基底段",742,491,88,60],["右下叶·后基底段",357,477,94,63],["左下叶·后基底段",543,543,54,32],["左下叶·外基底段",718,592,70,63],["左上叶·上舌段",759,303,94,73]],[["右上叶·前段",315,114,83,60],["左上叶·前段",553,110,82,60],["右下叶·上段",200,660,88,62],["左下叶·上段",610,684,91,62],["右中叶·内侧段",232,140,74,60],["右中叶·外侧段",77,282,68,61],["左上叶·下舌段",629,370,80,64],["右下叶·前基底段",78,532,85,62],["左下叶·前基底段",758,467,88,60],["右下叶·后基底段",335,519,90,62],["左下叶·后基底段",546,602,90,63],["右下叶·外基底段",150,573,69,63],["左下叶·外基底段",708,589,70,63],["左上叶·上舌段",731,207,95,69]],[["左上叶·前段",553,110,82,60],["右下叶·上段",200,660,88,62],["左下叶·上段",607,688,91,62],["右中叶·内侧段",232,140,74,60],["右中叶·外侧段",79,293,68,61],["左上叶·下舌段",658,379,80,64],["右下叶·前基底段",78,532,85,62],["左下叶·前基底段",758,467,88,60],["右下叶·后基底段",287,595,90,62],["左下叶·后基底段",548,620,54,32],["右下叶·外基底段",162,588,69,63],["左下叶·外基底段",708,589,70,63],["左上叶·上舌段",731,207,95,69]],[["左上叶·前段",553,106,82,60],["右下叶·上段",222,693,82,28],["右中叶·内侧段",232,140,74,60],["右中叶·外侧段",77,282,68,61],["左上叶·下舌段",629,350,80,64],["右下叶·前基底段",78,518,85,62],["左下叶·前基底段",760,467,88,60],["右下叶·后基底段",272,620,90,62],["左下叶·后基底段",566,642,90,63],["右下叶·外基底段",140,609,69,63],["左下叶·外基底段",735,583,70,63],["左上叶·上舌段",731,196,95,69]],[["右中叶·内侧段",238,136,74,60],["右中叶·外侧段",77,272,68,61],["左上叶·下舌段",630,347,80,64],["右下叶·前基底段",65,479,85,62],["左下叶·前基底段",760,467,88,60],["右下叶·后基底段",251,661,90,62],["左下叶·后基底段",599,673,90,63],["右下叶·外基底段",127,623,69,63],["左下叶·外基底段",746,580,70,63],["右下叶·内基底段",304,404,70,52],["左上叶·上舌段",731,196,95,69]],[["右中叶·内侧段",238,136,74,60],["右中叶·外侧段",77,272,68,61],["左上叶·下舌段",630,347,80,64],["右下叶·前基底段",65,479,85,62],["左下叶·前基底段",776,438,88,60],["右下叶·后基底段",251,661,90,62],["左下叶·后基底段",599,673,90,63],["右下叶·外基底段",127,623,69,63],["左下叶·外基底段",746,580,70,63],["右下叶·内基底段",304,400,70,52],["左上叶·上舌段",731,196,95,69]],[["右中叶·内侧段",238,126,74,60],["右中叶·外侧段",77,262,68,61],["左上叶·下舌段",649,321,80,64],["右下叶·前基底段",65,479,85,62],["左下叶·前基底段",776,438,88,60],["右下叶·后基底段",251,661,90,62],["左下叶·后基底段",599,673,90,63],["右下叶·外基底段",127,623,69,63],["左下叶·外基底段",752,556,70,63],["右下叶·内基底段",292,374,80,66],["左上叶·上舌段",688,160,94,73]],[["右中叶·内侧段",238,116,74,60],["右中叶·外侧段",77,252,68,61],["左上叶·下舌段",739,306,80,64],["右下叶·前基底段",45,449,85,62],["左下叶·前基底段",776,434,88,60],["右下叶·后基底段",251,661,90,62],["左下叶·后基底段",599,673,90,63],["右下叶·外基底段",127,623,69,63],["左下叶·外基底段",752,556,70,63],["右下叶·内基底段",280,374,80,66],["左上叶·上舌段",671,134,94,73]],[["右中叶·内侧段",238,116,74,60],["右中叶·外侧段",77,252,68,61],["左上叶·下舌段",739,306,80,64],["右下叶·前基底段",45,423,85,62],["左下叶·前基底段",776,408,88,60],["右下叶·后基底段",251,661,90,62],["左下叶·后基底段",599,673,90,63],["右下叶·外基底段",127,623,69,63],["左下叶·外基底段",752,556,70,63],["右下叶·内基底段",232,374,80,66],["左上叶·上舌段",673,126,94,73]],[["右中叶·内侧段",238,116,74,60],["右中叶·外侧段",77,232,68,61],["左上叶·下舌段",739,284,80,64],["右下叶·前基底段",45,415,85,62],["左下叶·前基底段",776,400,88,60],["右下叶·后基底段",251,661,90,62],["左下叶·后基底段",599,673,90,63],["右下叶·外基底段",127,623,69,63],["左下叶·外基底段",752,556,70,63],["右下叶·内基底段",226,342,80,66],["左上叶·上舌段",656,98,96,73]],[["右中叶·内侧段",238,116,74,60],["右中叶·外侧段",77,212,68,61],["左上叶·下舌段",731,262,80,64],["右下叶·前基底段",45,391,85,62],["左下叶·前基底段",776,376,88,60],["右下叶·后基底段",251,661,90,62],["左下叶·后基底段",599,673,90,63],["右下叶·外基底段",127,623,69,63],["左下叶·外基底段",752,556,70,63],["右下叶·内基底段",222,328,80,66],["左上叶·上舌段",664,96,96,73]],[["右中叶·内侧段",238,116,74,60],["右中叶·外侧段",77,212,68,61],["左上叶·下舌段",731,262,80,64],["右下叶·前基底段",45,391,85,62],["左下叶·前基底段",776,376,88,60],["右下叶·后基底段",251,661,90,62],["左下叶·后基底段",599,673,90,63],["右下叶·外基底段",127,623,69,63],["左下叶·外基底段",752,556,70,63],["右下叶·内基底段",222,328,80,66],["左上叶·上舌段",664,96,96,73]],[["右中叶·内侧段",238,116,74,60],["右中叶·外侧段",77,212,68,61],["左上叶·下舌段",724,241,80,64],["右下叶·前基底段",45,377,85,62],["左下叶·前基底段",776,362,88,60],["右下叶·后基底段",251,661,90,62],["左下叶·后基底段",599,673,90,63],["右下叶·外基底段",127,623,69,63],["左下叶·外基底段",752,556,70,63],["右下叶·内基底段",222,276,80,66],["左上叶·上舌段",668,96,96,73]],[["右中叶·内侧段",238,116,74,60],["右中叶·外侧段",77,212,68,61],["左上叶·下舌段",713,209,80,64],["右下叶·前基底段",33,372,85,62],["左下叶·前基底段",776,326,88,60],["右下叶·后基底段",251,661,90,62],["左下叶·后基底段",599,673,90,63],["右下叶·外基底段",127,623,69,63],["左下叶·外基底段",752,556,70,63],["右下叶·内基底段",222,246,80,66],["左上叶·上舌段",676,96,96,73]],[["右中叶·内侧段",242,116,74,60],["右中叶·外侧段",73,204,68,61],["左上叶·下舌段",717,209,80,64],["右下叶·前基底段",33,372,85,62],["左下叶·前基底段",776,326,88,60],["右下叶·后基底段",251,661,90,62],["左下叶·后基底段",599,673,90,63],["右下叶·外基底段",127,623,69,63],["左下叶·外基底段",752,556,70,63],["右下叶·内基底段",222,234,80,66],["左上叶·上舌段",680,96,96,73]]];
  const segmentTargets = [
    ['右上叶·后段',7], ['右中叶·外侧段',14], ['右下叶·上段',14],
    ['左上叶·上舌段',14], ['左下叶·后基底段',28]
  ];
  let segmentSlice = 7;
  function resetSegmentExample() {
    if (topicId === 'report-topic-1' && segmentTargets[exampleIndex]) segmentSlice=segmentTargets[exampleIndex][1];
  }
  function sliceHint() {
    const [target,start]=segmentTargets[exampleIndex];
    const present=segmentLabels[segmentSlice-1].some(([name])=>name===target);
    return present ? `第 ${segmentSlice} 层：找到金色边框的「${target}」，向相邻层滚动，观察该色区的范围怎样变化。` :
      `第 ${segmentSlice} 层未标出「${target}」。回到第 ${start} 层可重新找到这一学习目标。`;
  }
  function segmentFrame() {
    const marks = segmentLabels[segmentSlice-1].map(([name,x,y,w,h])=>{
      const lines = name.split('·');
      const width=Math.max(w+12, ...lines.map(line=>line.length*19+10));
      const cx=x+w/2,cy=y+h/2;
      return `<g><rect stroke="${name===segmentTargets[exampleIndex][0]?'#ffd359':'none'}" stroke-width="5" x="${cx-width/2}" y="${y-5}" width="${width}" height="${h+10}" rx="5" fill="#13242d"/>
        <text x="${cx}" y="${cy-(lines.length>1?4:-6)}" fill="white" text-anchor="middle" font-size="18">${lines[0]}${lines[1]?`<tspan x="${cx}" dy="21">${lines[1]}</tspan>`:''}</text></g>`;
    }).join('');
    return `<svg viewBox="0 0 976 952" aria-label="轴位肺段彩色标注，第 ${segmentSlice} 层" role="img" style="width:100%;display:block"><image href="assets/segment-atlas/${String(segmentSlice).padStart(2,'0')}.jpg" width="976" height="952"/>${marks}</svg>`;
  }
  function segmentViewer(){
    return `<section class="segment-lesson-stack">
      <div data-segment-frame>${segmentFrame()}</div>
      <label>切片 <output data-segment-position>${segmentSlice} / 28</output>
      <input type="range" aria-label="选择肺段切片" min="1" max="28" value="${segmentSlice}" style="width:100%" data-segment-range></label>
      <small>图源：Mets、Heineman、Smithuis，The Radiology Assistant。本站叠加中文标注。<a href="${segmentTutorial}#anatomy-lungsegments-on-ct" target="_blank" rel="noopener">原图对照</a></small></section>`;
  }
  function changeSegment(value){
    segmentSlice=Math.max(1,Math.min(28,value));
    root.querySelectorAll('[data-segment-frame]').forEach(el=>el.innerHTML=segmentFrame());
    root.querySelector('[data-slice-hint]').textContent=sliceHint();
    root.querySelectorAll('[data-segment-position]').forEach(el=>el.textContent=segmentSlice+' / 28');
    root.querySelectorAll('[data-segment-range]').forEach(el=>el.value=segmentSlice);
  }
  root.addEventListener('input', event=>{
    if(event.target.matches('[data-segment-range]')) changeSegment(Number(event.target.value));
  });
  let sliceDrag=null;
  root.addEventListener('pointerdown',event=>{
    const frame=event.target.closest('[data-segment-frame]');
    if(!frame||!event.isPrimary||event.button!==0)return;
    event.preventDefault();
    frame.setPointerCapture(event.pointerId);
    sliceDrag={id:event.pointerId,y:event.clientY,start:segmentSlice};
  });
  root.addEventListener('pointermove',event=>{
    if(sliceDrag?.id!==event.pointerId)return;
    const next=Math.max(1,Math.min(28,sliceDrag.start+Math.round((event.clientY-sliceDrag.y)/10)));
    if(next!==segmentSlice)changeSegment(next);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    root.addEventListener(type,event=>{
      if(sliceDrag?.id===event.pointerId)sliceDrag=null;
    });
  }
  let lastSliceScroll=0;
  root.addEventListener('wheel',event=>{
    if(!event.target.closest('[data-segment-frame]') || event.ctrlKey || !event.deltaY)return;
    event.preventDefault();
    if(Date.now()-lastSliceScroll<90)return;
    lastSliceScroll=Date.now();
    changeSegment(segmentSlice+Math.sign(event.deltaY));
  },{passive:false});
  function bronchialDiagram(example) {
    const [lobe,,branches,target] = example.branchLesson;
    const height = 55 + branches.length * 55;
    const mid = height / 2;
    return `<figure class="lb-report-figure"><svg viewBox="0 0 460 ${height}" role="img" aria-label="${lobe}段支气管分支示意" style="display:block;width:100%;background:#f4f8f3;border-radius:14px">
      <text x="14" y="${mid-12}" fill="#294c47">${lobe}支气管</text>
      <path d="M20 ${mid}H116" fill="none" stroke="#63887a" stroke-width="6"/>
      ${branches.map((branch,i)=>{const y=35+i*55;const color=i===target?'#a8512e':'#497782';return `<path d="M116 ${mid} Q145 ${mid} 158 ${y} H195" stroke="${color}" stroke-width="${i===target?7:3}" fill="none"/><text x="204" y="${y+6}" fill="${color}" font-size="17">${branch}</text>`}).join('')}
      </svg><figcaption>支气管归属示意 · 粗线标出本例路径，图中排列不代表 CT 方位。</figcaption></figure>`;
  }
  const radsVisualCases = [
    ['0','评估未完成',null,'看哪些肺野在扫描范围内。','部分肺野漏扫。','仍有肺组织无法评价，需要补齐影像。'],
    ['1','阴性',16,'找结节内粗大的爆米花样钙化。','全肺仅见这一处典型良性钙化结节。','这种钙化形态属于明确良性特征。'],
    ['2','良性或惰性表现',2,'找淡薄影，留意其中仍可见的肺纹理。','首次筛查，纯磨玻璃结节，平均径 20 mm。','基线纯磨玻璃结节平均径小于 30 mm，符合 2 类。'],
    ['3','可能良性',6,'找实性结节，沿它的外缘看一圈。','首次筛查，普通实性结节，平均径 7 mm。','7 mm 落在基线实性结节的 3 类区间：达到 6 mm，但不足 8 mm。'],
    ['4A','可疑',2,'先找淡影，再指出其中较密的实性部分。','首次筛查，部分实性结节。整体平均径 10 mm，实性成分平均径 7 mm。','整体达到 6 mm，实性成分达到 6 mm 但不足 8 mm，符合 4A。'],
    ['4B','高度可疑',7,'沿病灶外缘辨认实性结节的范围。','首次筛查，普通实性结节，平均径 16 mm。','这种结节的基线平均径达到 15 mm，即符合 4B。'],
    ['4X','有额外可疑征象',11,'沿结节边缘向外看，找放射状毛刺。','结节已符合 3 或 4 类，另有明显毛刺。','在原分级基础上，额外征象进一步增加怀疑，可归入 4X。']
  ];
  function radsSelector() {
    return `<fieldset class="lb-rads-select"><legend>选一类，对照图例</legend>
      <div class="lb-rads-tabs">${radsVisualCases.map(([code],i)=>`<label><input type="radio" name="rads-visual" value="${i}" ${code==='3'?'checked':''}><span>${code}</span></label>`).join('')}</div></fieldset>`;
  }
  function radsVisualCase(index) {
    const [code,,n,cue]=radsVisualCases[index];
    const image=n ? compareImages([[n,n===16||code==='4A'?1:0,cue]]) :
      `<div class="lb-rads-coverage" role="img" aria-label="示意图：扫描覆盖不完整"><span>已扫描区域</span><span>部分肺未覆盖</span></div>`;
    return image;
  }
  function radsReason(index) {
    const [code,title,,,given,why]=radsVisualCases[index];
    return `<h2>${code} 类 · ${title}</h2><h3>病例条件</h3><p>${given}</p><h3>为什么这样分</h3><p>${why}</p>
      ${radsCategoryGuide(code)}
      ${code==='3' ? '<details class="lb-disclosure"><summary>同样是 7 mm，如果是新发呢？</summary><p>归入 4A。新发普通实性结节的 4A 区间是 6 至不足 8 mm。读尺寸前，先核对是不是首次筛查。</p></details>' : ''}`;
  }
  root.addEventListener('change',event=>{
    if (event.target.name!=='rads-visual') return;
    const index=Number(event.target.value);
    root.querySelector('[data-rads-visual]').innerHTML=radsVisualCase(index);
    root.querySelector('[data-rads-reason]').innerHTML=radsReason(index);
  });

  const radsRules = {
    '0': [
      ['评估条件', '部分或全部肺野无法评价，或正在调取既往胸部 CT 完成必要对比。'],
      ['特殊情况', '某些提示感染或炎症的表现也可暂归 0 类，见原表附注 10。']
    ],
    '1': [
      ['全肺未见结节', '可归入 1 类。'],
      ['仅见典型良性结节', '例如含脂肪，或呈完全、中央、爆米花样或同心环状钙化。']
    ],
    '2': [
      ['普通实性', '基线平均径 <6 mm，或新发平均径 <4 mm。'],
      ['部分实性', '基线整体平均径 <6 mm。'],
      ['纯磨玻璃', '平均径 <30 mm；或达到 30 mm，且随访稳定或缓慢增长。'],
      ['其他情形', '特定形态的贴胸膜结节、部分气道结节及随访降级另有条件，见原表。']
    ],
    '3': [
      ['普通实性', '基线平均径 6 至不足 8 mm；新发平均径 4 至不足 6 mm。'],
      ['部分实性', '基线整体平均径 ≥6 mm 且实性成分平均径 <6 mm；或新发且整体平均径 <6 mm。'],
      ['纯磨玻璃', '基线或新发，平均径 ≥30 mm。'],
      ['其他情形', '某些非典型肺囊肿及原 4A 类病灶随访后的分级，见原表。']
    ],
    '4A': [
      ['普通实性', '基线平均径 8 至不足 15 mm；新发平均径 6 至不足 8 mm；或已增长且当前平均径 <8 mm。'],
      ['部分实性', '基线整体平均径 ≥6 mm，实性成分平均径 6 至不足 8 mm；或实性成分新出现或增大，当前平均径 <4 mm。'],
      ['其他情形', '段及更近端气道结节和某些非典型肺囊肿有专门条件，见原表。']
    ],
    '4B': [
      ['普通实性', '基线平均径 ≥15 mm；或新发或增长，当前平均径 ≥8 mm。'],
      ['部分实性', '基线实性成分平均径 ≥8 mm；或实性成分新出现或增大，当前平均径 ≥4 mm。'],
      ['随访', '实性或部分实性结节在多次筛查中持续缓慢增长，也需核对 4B 条款。气道结节和非典型肺囊肿的条件见原表。']
    ],
    '4X': [
      ['第一步', '结节本身已符合 3 类或 4 类条件。'],
      ['第二步', '发现进一步提高肺癌怀疑程度的影像征象，例如明显毛刺或可疑淋巴结。两步均满足时可归入 4X。']
    ]
  };
  function radsCategoryGuide(code) {
    const rows = radsRules[code].map(([label,rule]) =>
      `<p><strong>${label}</strong><br>${html(rule)}</p>`).join('');
    return `<details class="lb-disclosure" data-rads-rule="${code}"><summary>${code} 类判定规则与原表</summary>
      ${rows}<p><a href="https://healthcare.mgb.org/lung/rads.pdf#page=1" target="_blank" rel="noopener">打开 ACR Lung-RADS v2022 原表（PDF）↗</a></p></details>`;
  }
  const compareLessons = {
    'report-topic-8': {
      objective:'认识类别：从一张图看懂一个分级',
      explanation:'这节课用 ACR v2022 的筛查规则做教学。先核对基线还是复查，再分实性、部分实性和纯磨玻璃。实性看平均径，部分实性同时核对整体和实性成分尺寸。以下尺寸是题设，图片只用于认识密度。',
      comparison:[[2,0,'纯磨玻璃'],[2,1,'部分实性'],[6,0,'实性']],
      classification:true
    },
    'report-topic-3': {
      objective:'并排辨认三种结节密度',
      explanation:'先找 A 圈里的淡影，看血管轮廓是否仍可辨。再看 B 圈内是否同时有淡影和较密的实性成分。最后看独立实性病例，比较结节是否遮蔽内部肺纹理。疑似实性小点时，连续翻片排查穿行血管。',
      comparison:[[2,0,'纯磨玻璃 · 原图 2A'],[2,1,'部分实性 · 原图 2B'],[6,0,'实性 · 原图 6']]
    },
    'report-topic-4': {
      objective:'并排区分平滑、分叶和毛刺',
      explanation:'先描述整体外形，再判断能否清楚辨认结节与肺实质的分界，最后看边缘。图二沿结节外缘找弧形凸起及其间的凹陷，这就是分叶。图三从病灶边缘向外找放射状细线，这就是毛刺。两种征象可同时存在，细线还需连续翻片鉴别血管。',
      comparison:[[6,0,'平滑圆形 · 原图 6'],[7,0,'分叶 · 原图 7'],[11,0,'毛刺 · 原图 11']]
    }
  };
  function compareImages(panels) {
    return `<div class="lb-source-image lb-feature-comparison">${panels.map(([n,index,title])=>{
      const [extension,height]=atlasFiles[n];
      const crops={6:[57,167,54],7:[74,175,54],11:[63,169,58]};
      const crop=crops[n];
      const inset=crop?`<svg class="lb-feature-inset" viewBox="${crop.join(' ')} ${crop[2]}" role="img" aria-label="${title}局部放大"><image href="assets/report-ct-${n}.${extension}" width="307" height="${height}"/><circle cx="${crop[0]+crop[2]/2}" cy="${crop[1]+crop[2]/2}" r="${crop[2]*.38}" fill="none" stroke="#ffd359" stroke-width="1"/></svg>`:'';
      const top=Math.round(index*height/Math.round(height/256));
      return `<figure class="lb-source-panel"><figcaption>${title}</figcaption><div class="lb-panel-crop" style="aspect-ratio:307/256"><img alt="${title}" src="assets/report-ct-${n}.${extension}" style="width:100%;height:${height/256*100}%;left:0;top:${-top/256*100}%"></div>${inset}</figure>`;
    }).join('')}</div>`;
  }
  function learningExamples(group) {
    if (!group.startsWith('report-topic-')) return groupQuestions(group);
    const lesson=Number(group.split('-').pop());
    const entries=lesson===4?[...atlasLessons[4],...atlasLessons[5]]:atlasLessons[lesson];
    const cases = entries.map(([n,objective,explanation,step,reason],i)=>({
      id:group+'-example-'+i, number:String(i+1).padStart(2,'0'), atlas:[n], objective, explanation, measurement:group==='report-topic-2',
      step,reason,imageNote:step?'图像用于辨认结节类型，毫米数值来自教学题设。':'先按观察提示定位，再放大对照原图。',
      citation:{author:'Snoeckx 等，Insights into Imaging（2018）',source:reportSource+'#Fig'+n,license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',changes:'保留原始比例，多面板按字母顺序排列。'}
    }));
    if (compareLessons[group]) cases.unshift({...cases[0],...compareLessons[group],id:group+'-comparison',imageNote:'按从左到右的顺序比较。图例为教学病例，名称标在各图上方。',citation:{...cases[0].citation,source:reportSource}});
    if (group !== 'report-topic-1') return cases.map((item,i)=>({...item,number:String(i+1).padStart(2,'0')}));

    const anatomy = bronchialExamples.map((entry,i)=>{
      const [lobe,title,branches,target,method] = entry;
      return {id:'bronchi-'+i,number:String(i+1).padStart(2,'0'),branchLesson:entry,
        objective:lobe+' · '+title, explanation:method+' 本例沿粗线追到 '+branches[target]+'，报告位置写为“'+lobe+branches[target].split(' ').pop()+'”。',
        imageNote:'B 表示支气管，S 表示相应肺段。先看肺叶，再沿粗线读出段支。',
        anatomySource:true};
    });
    const caseSeries = [
      ['A',[223,4,176,117],'右肺上叶前段（S3）','先看病灶位于患者右侧，再在完整 CT 中沿右上叶前段支气管 B3 追向目标。'],
      ['B',[223,123,176,135],'右肺下叶上段（S6）','注意病灶偏后。回看连续层面时先找斜裂，再追踪下叶上段支气管 B6；仅凭层面较高容易误填上叶。'],
      ['C',[223,261,176,164],'右肺下叶前基底段（S8）','同样位于下叶，仍需区分上段与基底段。连续追踪前基底段支气管 B8，并核对其与病灶的空间关系。']
    ].map(([letter,casePanel,location,reason],i)=>({
      id:'segment-patient-'+letter,number:String(anatomy.length+cases.length+i+1).padStart(2,'0'),
      objective:'多发结节病例 · 定位目标 '+letter,casePanel,caseAnswer:location,caseReason:reason,
      explanation:'这是一名患者的三个不同目标。先辨认患者侧别，再写出你判断的肺叶与肺段；想一想还需要追踪哪支支气管。',
      imageNote:'图中为文献选取的单层 CT，肺段参考答案取自原病例报告。',
      citation:{author:'Imanishi 等，Surgical Case Reports（2018）',source:'https://doi.org/10.1186/s40792-018-0441-4',license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',changes:'按原图 1 的 A、B、C 面板分别展示。'}
    }));
    return anatomy.concat(cases.map((item,i)=>({...item,number:String(anatomy.length+i+1).padStart(2,'0')})),caseSeries);
  }
  const reportQuestions = reportItems.map(([figure,prompt,correct,other,explanation],index) => {
    const lesson = Math.floor(index / 5);
    const caption = figure === '24' ? '病灶内可见不规则的空气支气管征。' : figureEvidence[figure];
    return { id:'report-'+(index+1), group:'report-topic-'+(lesson===5?4:lesson), figure, prompt,
      objective:prompt, explanation, caption, answer:'a',
      options:[{id:'a',text:correct},{id:'b',text:other}], imageNote:'配图用于识别征象；题干另行给出的尺寸、检查条件或既往史按题设判断。',
      citation:{author:'Snoeckx 等，Insights into Imaging（2018）',source:reportSource+'#Fig'+figure,license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',changes:'原图未编辑。'} };
  });
  const radsDrills = [
    ['solid-baseline','普通实性结节','首次筛查','6.5 mm',1,0,'3','首次筛查时，普通实性结节平均径达到 6 mm、未满 8 mm，归 3 类。'],
    ['solid-new','普通实性结节','年度复查，上次同一部位无结节，本次新发','6.5 mm',6,0,'4A','新发普通实性结节平均径达到 6 mm、未满 8 mm，归 4A 类。'],
    ['part-solid','部分实性结节','首次筛查','整体 13.0 mm，实性成分 8.0 mm',2,1,'4B','基线部分实性结节的实性成分平均径达到 8 mm，符合 4B。这里要单独读实性成分的尺寸。'],
    ['ground-glass','纯磨玻璃结节','首次筛查','29.0 mm',2,0,'2','基线纯磨玻璃结节平均径小于 30 mm，符合 2 类。']
  ].map(([key,type,screening,diameter,figure,panel,answer,explanation])=>({
    id:'rads-'+key, group:'report-topic-8', objective:type+' · '+screening,
    prompt:'按 Lung-RADS v2022，这个结节属于哪一类？',
    caseFacts:[['结节类型',type],['筛查条件',screening],['平均径',diameter]],
    comparison:[[figure,panel,type+' · CT 图例']],answer,explanation,
    options:['2','3','4A','4B'].map(id=>({id,text:id+' 类'})),
    imageNote:'CT 用于辨认结节类型。筛查经过和毫米数值为本题设定，假定无其他影响分级的发现。',
    citation:{author:'Snoeckx 等，Insights into Imaging（2018）',source:reportSource+'#Fig'+figure,
      license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',changes:'按原图面板展示，保留原始比例。'}
  }));
  function caseFactsTable(question) {
    return `<table class="lb-case-facts"><caption>本题病例条件</caption><tbody>${question.caseFacts.map(([label,value])=>
      `<tr><th scope="row">${html(label)}</th><td>${html(value)}</td></tr>`).join('')}</tbody></table>`;
  }
  reportLessons.forEach(([title,subtitle],i)=>{
    if (i===5) return;
    topics.push({id:'report-topic-'+i,title:i===4?'形态与边缘征象':title,subtitle:i===4?'整体形状、边界、分叶与毛刺':subtitle,color:'mint',icon:'book',cover:covers[i]});
  });
  const chapters = [
    {title:'认识胸部 CT', goal:'先找正常结构，再辨认病灶，最后检查图像质量。', ids:['normal','lesion','quality']},
    {title:'定位与测量', goal:'选定同一个目标，依次回答有几个、在哪里、有多大。', ids:['report-topic-0','report-topic-1','report-topic-2']},
    {title:'描述与分类', goal:'描述目标的密度和边缘，结合邻近结构、既往检查，最后练习分类。', ids:['report-topic-3','report-topic-4','report-topic-6','report-topic-7','report-topic-8']}
  ];
  let chapterIndex = 0;
  const topicById = id => topics.find(topic => topic.id === id);
  const chapterFor = id => chapters.findIndex(chapter => chapter.ids.includes(id));
  function progressFor(id) {
    return tools.summarize(groupQuestions(id), saved.answers);
  }
  function suggestedTopic() {
    const incomplete = topics.filter(topic => {
      const {answered,total} = progressFor(topic.id);
      return answered < total;
    });
    return incomplete.find(topic => progressFor(topic.id).answered)
      || incomplete.find(topic => saved.viewed.includes(topic.id)) || incomplete[0];
  }
  function topicCard(id) {
    const topic = topicById(id);
    const questions = groupQuestions(id);
    const {answered,total} = progressFor(id);
    const preview = topic.cover ? atlasImage(topic.cover,true)
      : studyImage(questions.find(q => q.id === topic.previewId) || questions[0],false,true);
    return `<button class="lb-topic lb-course-card" data-action="topic" data-topic="${id}">
      <div class="lb-card-preview">${preview}</div>
      <h3>${sectionLabel(id)} · ${topic.title}</h3><p>${topic.subtitle}</p>
      <div class="lb-topic-foot"><span>练习 ${answered} / ${total}</span><strong>${answered === total ? '复习本节' : saved.viewed.includes(id) ? '继续学习' : '进入本节'} →</strong></div>
    </button>`;
  }
  function overview() {
    const result = tools.summarize(bank.questions, saved.answers);
    const suggested = suggestedTopic();
    const resume = suggested && progressFor(suggested.id).answered > 0;
    const chapter = chapters[chapterIndex];
    return `<section class="lb-course-intro">
      <div><span class="lb-course-label">${icon('book')} 新手教程 · ${chapters.length} 章 ${chapters.flatMap(c=>c.ids).length} 节</span><h1 tabindex="-1">${root.parentElement.matches('.rd-studying')?'课程概览':'基础知识学习'}</h1>
      <p>先读图，再独立答题，最后对照解析回顾。</p>
      <div class="lb-study-actions"><button class="lb-button" data-action="${resume ? 'resume-topic' : 'topic'}" data-topic="${suggested?.id || topics[0].id}">
        ${!suggested ? '从头复习' : resume ? '继续练习' : saved.viewed.includes(suggested.id) ? '继续学习' : '开始学习'} · ${(suggested || topics[0]).title} ${icon('arrow')}</button>
      </div></div>
      <div class="lb-course-progress"><b>学习进度</b><strong>${result.answered}<small> / ${result.total} 题</small></strong>
        <progress aria-label="教程答题进度" value="${result.answered}" max="${result.total}"></progress>
        <span>${storageAvailable ? (window.account ? '答题进度随账号保存' : '答题进度保存在此浏览器') : '进度暂存于本页'}</span></div>
    </section>
    <nav class="lb-chapters" aria-label="选择学习章节">${chapters.map((item,i)=>`<button data-action="chapter" data-index="${i}" aria-pressed="${i===chapterIndex}"><span>第${'一二三'[i]}章</span><strong>${item.title}</strong></button>`).join('')}</nav>
    <section aria-label="${chapter.title}"><div class="lb-catalog-heading"><h2>${chapter.title}</h2><p>${chapter.goal}</p></div>
      <div class="lb-topic-grid lb-bank-topics">${chapter.ids.map(topicCard).join('')}</div></section>`;
  }

  // Keys refer to the reviewed image layout in imaging-basics-v3. Never change answer IDs here.
  const structureGuide = {
    N01: ['如何识别肺血管的分支形态？',
      '在局部放大图的黄框下缘找到较粗的亮影。沿它向图上方追踪至分叉，再看左上方细支，观察管径变化。',
      '黄框内的亮影相互连接，分支向肺外周逐渐变细。含气支气管中央可见低密度管腔，肺裂常呈细线状。单个圆形亮点也可能是血管横断面，需要结合相邻层面判断。'],
    N02: ['如何区分含气支气管与肺血管？',
      '在黄框内找到上下两个暗区。先看上方椭圆形暗区的中心，再沿边缘辨认管壁，与旁边的软组织密度影比较。',
      '支气管内的空气呈低密度，管壁较管腔亮。肺血管横断面通常呈软组织密度。判断时要同时观察管腔、管壁和所在位置，不能只看形状。'],
    N09: ['如何在气管分叉附近辨认主支气管？',
      '先在定位图中找到后方的椎体。向图上方看，比较椎体前方左右两个含气管腔，再对照放大图中黄框内的管腔。',
      '结合气管分叉附近的位置和成对的含气管腔，标记处符合主支气管。若有连续切片，可向头侧追踪至气管分叉确认。'],
    N11: ['如何辨认局部含气肺实质？',
      '只看放大图黄框内的区域。比较大面积暗色背景与散在细小亮点、细线的密度及分布。',
      '框内以低密度含气背景为主，其间可见少量肺纹理，符合这一区域含气肺实质的表现。判断范围仅限黄框内，不能据此推断全肺正常。'],
    N13: ['如何在胸部 CT 上辨认心脏？',
      '先在定位图中辨认两侧含气肺野，再看两肺之间、椎体前方的大块软组织。对照软组织窗，沿黄框内的外缘观察轮廓。',
      '结合两肺之间、椎体前方的位置及较大的连续软组织轮廓，可辨认心脏。椎体位于后方，降主动脉在该层面呈较小的血管截面。']
  };
  function sectionLabel(id) {
    const chapter=chapters[chapterFor(id)];
    return '第'+'一二三四五六七八九十'[chapter.ids.indexOf(id)]+'节';
  }
  function guideOverlay(id,index) {
    if(id!=='N01'||index!==1)return '';
    return `<svg class="lb-vessel-guide" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path d="M55 62L55 24M52 27L55 24L58 27" fill="none" stroke="#071c28" stroke-width="2.3"/>
      <path d="M55 62L55 24M52 27L55 24L58 27" fill="none" stroke="#65f6ed" stroke-width="1.2" stroke-linecap="round"/>
    </svg>`;
  }
  const observationCues = {
    L01:'先圈出目标边缘，再比较病灶内部和附近肺野的亮度。',
    L08:'沿近圆形局灶影的轮廓走一圈，再观察内部是否均匀。',
    L13:'在靠近胸膜的位置找到淡影，看看淡影里的肺纹理是否可辨。',
    L14:'先指出较淡的区域，再指出其中最密的一块，分别描述两处。',
    L15:'先看整个病变的边缘，再找内部含气区域的边界。',
    Q13:'从淡薄病灶移向周围肺野，比较左右图中细碎颗粒的表现。',
    Q14:'沿血管边缘描一遍，留意附近是否还有形状相似的第二道边。',
    Q06:'从标记处顺着亮影向外看，观察它能否连续追踪。',
    Q04:'在两图中找同一条小血管，看看在哪幅图里更容易追踪。'
  };
  function quickCheck(example,questions) {
    const available=questions.filter(q=>!q.imagePlaceholder);
    const direct=available.find(item=>item.id===example.id);
    const related=available.find(item=>item.figure && example.atlas?.includes(Number(item.figure)));
    const q=direct || related || available.find(item=>!saved.answers[item.id]) || available[0];
    if(!q)return '';
    return `<button class="lb-button quick-launch" data-action="open-quick" aria-haspopup="dialog">${icon('book')}练一练</button>
      <dialog class="lb-quick" data-question="${html(q.id)}" aria-labelledby="quick-title">
        <header class="quick-head"><strong id="quick-title">练一练</strong>
          <button type="button" data-action="close-quick" aria-label="关闭练一练" autofocus>×</button>
        </header>
      <div class="quick-body">
        <div class="quick-visual">${studyImage(q,false)}
          ${q.caseFacts ? caseFactsTable(q) : ''}
        </div>
        <fieldset><legend>${html(q.prompt)}</legend>
          <p class="quick-hint">选择后查看解析，不计入本节练习进度。</p>
          <div class="quick-options">${orderedOptions(q).map((opt,i)=>`<label>
            <input type="radio" name="quick-answer" value="${html(opt.id)}">
            <b>${String.fromCharCode(65+i)}</b><span>${html(opt.text)}</span></label>`).join('')}
          </div>
        </fieldset>
        <div class="quick-result" role="status" hidden><strong></strong><p>${html(q.explanation)}</p></div>
      </div>
    </dialog>`;
  }

  function detail() {
    const topic = topicById(topicId);
    const questions = groupQuestions(topicId);
    const examples = learningExamples(topicId);
    const example = examples[exampleIndex];
    const basic = chapterFor(topicId) === 0;
    const isRads = topicId === 'report-topic-8';
    const last = exampleIndex === examples.length-1;
    return `<div class="lb-lesson-heading"><h1 tabindex="-1">${topic.title}</h1>
      <p>${isRads ? '按 ACR v2022 学三步：先认识类别，再跟着算一题，最后自己判一题。' : topic.subtitle}</p></div>
      <div class="lb-lesson-controls">
        <label class="lb-example-picker">第 ${exampleIndex+1} 题 / 共 ${examples.length} 题<select id="learningExamplePicker" aria-label="选择本节题库">${examples.map((item,i)=>`<option value="${i}" ${i===exampleIndex?'selected':''}>${html(item.objective)}</option>`).join('')}</select></label>
        <div class="lb-example-turn"><button class="lb-text-button" data-action="prev-example" ${exampleIndex===0?'disabled':''}>← 上一题</button>
        <button class="lb-button" data-action="${last?'topic-practice':'next-example'}">${last?'本节练习 · '+questions.length+' 题':'下一题'} ${icon('arrow')}</button></div>
      </div>
      ${example.classification ? radsSelector() : ''}
      <div class="lb-detail-grid lb-focused-lesson ${example.classification?'lb-rads-lesson':''}">
        <div class="lb-image-panel"><div class="lb-image-header"><span>${example.branchLesson ? '连续切片 · 上下拖动图像或滚动切层' : example.classification ? '分类图例 · 选择类别对照' : '教学影像'}</span><button class="lb-text-button" data-action="zoom">⤢ 放大查看</button></div>
          ${example.classification ? `<div data-rads-visual>${radsVisualCase(3)}</div>` : studyImage(example,true)}
          ${example.classification ? '' : `<div class="lb-image-footer"><span>${imageNote(example,true)}</span></div>`}${imageCredit(example)}</div>
        <article class="lb-detail-copy lb-lesson-notes">${example.classification ? `<div data-rads-reason aria-live="polite">${radsReason(3)}</div>` : `<h2>${html(example.objective)}</h2>
          ${basic ? `<p class="lb-observe"><strong>观察提示</strong>${html(structureGuide[example.id]?.[1] || observationCues[example.id] || example.objective)}</p><details class="lb-disclosure"><summary>查看判断依据</summary><p><strong>${html(optionText(example,example.answer))}</strong></p><p>${html(example.explanation)}</p></details>` :
          example.step ? `<p>${html(example.explanation)}</p><p class="lb-observe">${html(example.step)}</p><details class="lb-disclosure" ${exampleIndex===1?'open':''}><summary>${exampleIndex===1?'算完后怎样定级？':'核对我的判断'}</summary><p>${html(example.reason)}</p></details>` : lessonExplanation(example)}`}
          ${example.classification ? `<details class="lb-disclosure"><summary>平均径怎么算？</summary><p>在同一平面量长径和垂直短径，取平均值并记录到 0.1 mm。例如 (8.0 + 6.0) ÷ 2 = 7.0 mm。部分实性结节分别记录整体和实性成分的平均径。</p></details><details class="lb-disclosure"><summary>筛查分级与报告模板</summary><p>本节使用 ACR v2022。S 是附加标记，用于与肺癌无关、但具有或可能具有临床意义的发现。项目报告模板中的 4C、5 等选项属于另一套表单。</p></details>` : ''}
          ${example.measurement ? measurementGuide() : ''}
          ${example.branchLesson ? `<p class="lb-observe" data-slice-hint>${sliceHint()}</p>${bronchialDiagram(example)}` : ''}
          ${example.caseAnswer ? `<details class="lb-disclosure"><summary>核对肺叶、肺段与定位依据</summary><p><strong>${example.caseAnswer}</strong></p><p>${example.caseReason}</p></details>` : ''}
          ${topicId === 'report-topic-1' ? `<details class="lb-disclosure"><summary>复习肺叶与肺段的定位顺序</summary>${anatomyGuide}</details>` : ''}
          ${quickCheck(example,questions)}
        </article>
      </div>`;
  }

  function lessonExplanation(example) {
    const first = example.explanation.indexOf('。') + 1;
    if (!first || first === example.explanation.length || example.explanation.length < 55) return `<p>${html(example.explanation)}</p>`;
    return `<p>${html(example.explanation.slice(0,first))}</p><details class="lb-disclosure"><summary>展开观察步骤</summary><p>${html(example.explanation.slice(first))}</p></details>`;
  }

  function practice() {
    const question = queue[position];
    const answer = saved.answers[question.id];
    selected = answer || null;
    const options = orderedOptions(question);
    const referenceIndex = options.findIndex(option => option.id === question.answer);
    const matches = answer === question.answer;
    const progress = tools.summarize(queue, saved.answers);
    return `<div class="lb-lesson-heading"><h1 tabindex="-1">${topicById(question.group).title} · 看图练习</h1><p>${answer ? "对照答案与解析，准备好后进入下一题。" : "先观察题图，选择一个答案后提交，即可查看解析。"}</p></div>
      <div class="lb-quiz-progress"><span>第 <b>${position + 1}</b> / ${queue.length} 题</span><div role="progressbar" aria-label="练习进度" aria-valuemin="0" aria-valuemax="${queue.length}" aria-valuenow="${progress.answered}"><i style="width:${progress.answered / queue.length * 100}%"></i></div><span>${progress.answered} 题已提交</span></div>
      <div class="lb-quiz-grid">
        <div class="lb-image-panel">
          <div class="lb-image-header"><span>${displayNumbers[question.id]} · ${question.imagePlaceholder ? '占位图' : question.caseFacts ? '教学 CT' : showAnswer ? '答案图' : '题图'}</span><button class="lb-text-button" data-action="zoom">⤢ 放大查看</button></div>
          ${answer && !question.caseFacts ? `<div class="lb-image-tabs"><button data-action="question-image" aria-pressed="${!showAnswer}">查看题图</button><button data-action="answer-image" aria-pressed="${showAnswer}">查看答案图</button></div>` : ''}
          ${studyImage(question, Boolean(answer) && showAnswer)}
          <div class="lb-image-footer"><span>${imageNote(question,Boolean(answer) && showAnswer)}</span></div>${imageCredit(question)}
        </div>
        <div class="lb-question-panel">
          <h2 id="lbQuestionTitle">${html(question.prompt)}</h2>
          ${question.caseFacts ? caseFactsTable(question) : ''}
          <fieldset class="lb-options" aria-labelledby="lbQuestionTitle" ${answer || question.imagePlaceholder ? 'disabled' : ''}>
            <legend class="lb-sr-only">请选择一个答案</legend>
            ${options.map((option, index) => `<label class="lb-option ${answer === option.id ? 'is-selected' : ''} ${answer && option.id === question.answer ? 'is-reference' : ''}">
              <input type="radio" name="lb-answer" value="${html(option.id)}" ${answer === option.id ? 'checked' : ''}>
              <span class="lb-option-letter">${'ABCD'[index]}</span><span>${html(option.text)}</span><span class="lb-option-dot"></span>
            </label>`).join('')}
          </fieldset>
          ${question.imagePlaceholder ? `<div class="lb-feedback" role="status"><span>${icon('image')}</span><div><strong>图片待补充</strong><p>当前图片用于版式预览，补充对应影像后开放作答。</p></div></div><button class="lb-button" data-action="next">${position === queue.length - 1 ? '查看本节小结' : '下一题'} ${icon('arrow')}</button>` : answer ? `<div class="lb-feedback ${matches ? 'lb-matched' : 'lb-needs-review'}" role="status"><span>${matches ? icon('check') : '↻'}</span><div>
            <strong>${matches ? '回答正确' : '再观察一次'}</strong>
            ${matches ? '' : `<p>正确答案为 ${'ABCD'[referenceIndex]} · ${html(optionText(question, question.answer))}。</p>`}
            <p>${html(question.explanation)}</p>
            ${question.id==='rads-solid-new' && saved.answers['rads-solid-baseline'] ? '<p><strong>同为 6.5 mm：</strong>首次筛查为 3 类；复查新发为 4A 类。</p>' : ''}
          </div></div>
          <div class="lb-question-actions"><button class="lb-text-button" data-action="reanswer">重新作答</button><button class="lb-button" data-action="next">${position === queue.length - 1 ? '查看本节小结' : '下一题'} ${icon('arrow')}</button></div>`
            : `<button class="lb-button lb-submit" data-action="submit" disabled>提交答案 ${icon('arrow')}</button>`}
        </div>
      </div>
      <div class="lb-question-bottom"><button class="lb-text-button" data-action="previous" ${position === 0 ? 'disabled' : ''}>← 上一题</button><button class="lb-text-button" data-action="overview">保存进度，稍后继续 ↗</button></div>`;
  }

  function summary() {
    const all = groupQuestions(topicId);
    const result = tools.summarize(all, saved.answers);
    const last=saved.lastAttempt?.[topicId];
    const nextTopic = topics[topics.indexOf(topicById(topicId)) + 1];
    return `<div class="lb-summary">
      <div class="lb-summary-icon">${icon('check')}</div><h1 tabindex="-1">${topicById(topicId).title} · 本节小结</h1>
       ${Number.isInteger(last?.correct)&&Number.isInteger(last?.answered)?`<p>上一轮答对 ${last.correct} / ${last.answered} 道已提交题目</p>`:''}
      <div class="lb-summary-stats">
        <div><strong>${result.answered}<small> / ${result.total}</small></strong><span>本节已提交</span></div>
        <div><strong>${result.correct}<small> / ${result.answered}</small></strong><span>答对题目</span></div>
        <div><strong>${result.wrong.length}</strong><span>待回顾题目</span></div>
      </div>
      <div class="lb-summary-actions">
        <button class="lb-button lb-outline" data-action="review-wrong" ${result.wrong.length ? '' : 'disabled'}>回顾待复习题</button>
        <button class="lb-button lb-outline" data-action="restart" ${result.answered ? '' : 'disabled'}>重新练习</button>
        ${result.answered < result.total ? '<button class="lb-button" data-action="topic-practice">继续未答题 →</button>' : nextTopic ? `<button class="lb-button" data-action="topic" data-topic="${nextTopic.id}">下一节 · ${nextTopic.title} →</button>` : '<button class="lb-button" data-action="overview">返回课程目录 →</button>'}
      </div>
    </div>
    ${topicId==='report-topic-8' && radsDrills.every(q=>saved.answers[q.id]) ? `<div class="lb-case-review"><table class="lb-case-facts"><caption>四道分级题对照</caption><thead><tr><th>结节类型</th><th>筛查条件</th><th>平均径</th><th>参考分级</th></tr></thead><tbody>${radsDrills.map(q=>`<tr>${q.caseFacts.map(([,v])=>`<td>${html(v)}</td>`).join('')}<td>${q.answer} 类</td></tr>`).join('')}</tbody></table></div>` : ''}
    <div class="lb-section-title"><h2>回顾作答</h2><button class="lb-text-button" data-action="overview">回到学习概览 ↗</button></div>
    <div class="lb-review-grid">${all.map((question, index) => {
      const answer = saved.answers[question.id];
      const status = question.imagePlaceholder ? '图片待补充' : answer ? answer === question.answer ? '回答正确' : '待回顾' : '尚未作答';
      return `<button class="lb-review-card" data-action="review-question" data-index="${index}"><span class="lb-review-number">${displayNumbers[question.id]}</span><div><strong>${html(question.objective)}</strong><small>${status}</small></div><span>↗</span></button>`;
    }).join('')}</div>`;
  }

  function render() {
    root.classList.remove('lb-no-direction');
    const step = page === 'practice' ? 1 : page === 'summary' ? 2 : 0;
    const inHub = root.parentElement.matches('.rd-studying');
    const focused = page === 'drills';
    if(inHub)window.rounds.studyHeader(focused);
    let content;
    if (focused) {
      content = '<section id="focusDrills" aria-label="能力训练"></section>';
    } else if (!bank) {
      content = `<div class="lb-summary"><h1 tabindex="-1">${loadError ? '题库暂时无法打开' : '正在载入题库'}</h1><p>${html(loadError || '请稍候…')}</p>${loadError ? '<button class="lb-button" data-action="retry">重新载入</button>' : ''}</div>`;
    } else {
      content = page === 'overview' ? overview() : page === 'detail' ? detail() : page === 'practice' ? practice() : summary();
    }
    const current = bank && (page === 'practice' ? queue[position] : page === 'detail' ? learningExamples(topicId)[exampleIndex] : null);
    root.innerHTML = `<div class="lb-shell">
      ${inHub?'':`<div class="lb-topbar"><div class="ei-course-brand"><img class="ei-course-logo" src="assets/imed-ilr.svg?v=ilrfirst2" alt="ILR · iMED — Education Intelligence for Lung Radiology"><div class="game-name">EI · 放射科规培生教学游戏<span class="brand-en" lang="en">EI · Training Game for Radiology Residents</span></div></div>
        <nav class="ei-course-nav" aria-label="学习导航"><button class="lb-back" data-action="work">← <span>返回影像工作台</span></button><span aria-hidden="true">›</span><span class="lb-topbar-title">${icon('book')} ${focused?'能力训练':'基础知识学习'}</span></nav>

      </div>`}
      <div class="lb-body">
        ${bank && !focused && page !== 'overview' ? `<div class="lb-course-nav">
        <nav class="lb-breadcrumb" aria-label="当前位置"><button data-action="overview">← 课程目录</button><span>/</span><span>第${'一二三'[chapterIndex]}章 · ${chapters[chapterIndex].title}</span><span>/</span><span>${sectionLabel(topicId)} · ${topicById(topicId).title}</span></nav>
        <nav class="lb-stage-nav" aria-label="本节学习流程">${['本节题库','本节练习','本节小结'].map((label,i)=>`<button data-action="${['examples','topic-practice','lesson-summary'][i]}" ${i===step?'aria-current="step"':''}><span>${i+1}</span>${label}</button>`).join('')}</nav></div>` : ''}
        ${content}
        <div class="lb-footer"><span>EI · 放射科规培生教学游戏</span></div>
      </div>
    </div>
    ${current ? `<dialog class="lb-zoom-dialog" aria-label="教学图像预览"><div class="lb-image-header"><strong>${current.number || displayNumbers[current.id]} · ${current.imagePlaceholder ? '占位图' : current.caseFacts ? '教学 CT' : (current.atlas || current.branchLesson) ? '本节题库' : page === 'detail' || showAnswer ? '答案图' : '题图'}</strong><button class="lb-text-button" data-action="close-zoom" autofocus>关闭 ✕</button></div>${current.classification ? '<div class="lb-rads-gallery" data-rads-zoom></div>' : studyImage(current, page === 'detail' || showAnswer)}</dialog>` : ''}`;
    if (focused) window.focusDrills.mount(root.querySelector('#focusDrills'),drill,changeDrill,html);
    if (inHub) root.parentElement.scrollTop = 0;
    else window.scrollTo(0, 0);
    root.querySelector('h1')?.focus({ preventScroll: true });
  }

  function startPractice() {
    queue = groupQuestions(topicId);
    const next = queue.findIndex(question => !saved.answers[question.id]);
    position = next < 0 ? 0 : next;
    page = next < 0 ? 'summary' : 'practice';
    showAnswer = false;
  }

  root.addEventListener('error', event => {
    if (event.target.tagName !== 'IMG') return;
    event.target.hidden = true;
    const fallback = event.target.parentElement.querySelector('.lb-image-error');
    if (fallback) fallback.hidden = false;
  }, true);

  root.addEventListener('change', event => {
    if(event.target.matches('[data-direction]')){
      root.classList.toggle('lb-no-direction',!event.target.checked);
      return;
    }
    if (event.target.id === 'learningExamplePicker') {
      exampleIndex = Number(event.target.value);
      trackView(true);
      resetSegmentExample();
      render();
      return;
    }
    if (event.target.name === 'quick-answer') {
      const box=event.target.closest('.lb-quick');
      const q=groupQuestions(topicId).find(item=>item.id===box.dataset.question);
      const result=box.querySelector('.quick-result');
      const correct=event.target.value===q.answer;
      result.querySelector('strong').textContent=correct?'回答正确':'正确答案为 '+optionText(q,q.answer);
      result.hidden=false;
      result.classList.toggle('is-correct',correct);
      box.querySelectorAll('input').forEach(input=>{
        input.parentElement.classList.toggle('quick-right',input.value===q.answer);
        input.parentElement.classList.toggle('quick-wrong',input.checked && !correct);
      });
      return;
    }
    if (event.target.name !== 'lb-answer') return;
    selected = event.target.value;
    root.querySelectorAll('.lb-option').forEach(label => label.classList.toggle('is-selected', label.querySelector('input').checked));
    root.querySelector('[data-action="submit"]').disabled = false;
  });

  root.addEventListener('click', async event => {
    const button = event.target.closest('button[data-action]');
    if (!button || button.disabled) return;
    const action = button.dataset.action;
    if(action==='open-quick'){
      const dialog=root.querySelector('dialog.lb-quick');
      dialog.showModal();
      dialog.querySelector('.quick-body').scrollTop=0;
      return;
    }
    if(action==='close-quick')return button.closest('dialog').close();

    if (action === 'work') { if(!window.rounds?.leaveLesson()) returnToWork(); return; }
    if (action === 'retry') {
      const pending = loadBank();
      render();
      await pending;
      if (!root.hidden) render();
      return;
    }
    if (!bank) return;
    const previousPage = page;
    switch (action) {
      case 'overview': page = 'overview'; break;
      case 'chapter':
        chapterIndex = Number(button.dataset.index);
        break;
      case 'examples': page = 'detail'; break;
      case 'prev-example':
      case 'next-example':
        exampleIndex += action === 'next-example' ? 1 : -1;
        resetSegmentExample();
        break;
      case 'resume-topic':
      case 'topic':
        topicId = button.dataset.topic;
        chapterIndex = chapterFor(topicId);
        exampleIndex = 0;
        resetSegmentExample();
        page = 'detail';
        if (!saved.viewed.includes(topicId)) { saved.viewed.push(topicId); persist(); }
        if (action === 'resume-topic') startPractice();
        break;
      case 'topic-practice': startPractice(); break;
      case 'lesson-summary':
        page = 'summary';
        break;
      case 'submit': {
        const question = queue[position];
        if (question.imagePlaceholder || !question.options.some(option => option.id === selected)) return;
        saved.answers[question.id] = selected;
        showAnswer = true;
        persist();
        break;
      }
      case 'next':
        if (position < queue.length - 1) position++;
        else page = 'summary';
        showAnswer = Boolean(saved.answers[queue[position].id]);
        break;
      case 'previous':
        position = Math.max(0, position - 1);
        showAnswer = Boolean(saved.answers[queue[position].id]);
        break;
      case 'reanswer':
        delete saved.answers[queue[position].id];
        showAnswer = false;
        persist();
        break;
      case 'restart': {
        queue = groupQuestions(topicId);
        const {correct,answered}=tools.summarize(queue,saved.answers);
        const lastAttempt={...saved.lastAttempt,[topicId]:{correct,answered}};
        queue.forEach(question => {
          delete saved.answers[question.id];
          delete saved.optionOrder[question.id];
        });
        saved = tools.hydrate(bank, saved);
        saved.lastAttempt=lastAttempt;
        persist();
        position = 0;
        showAnswer = false;
        page = 'practice';
        break;
      }
      case 'review-wrong': {
        queue = groupQuestions(topicId).filter(question => saved.answers[question.id] && saved.answers[question.id] !== question.answer);
        position = 0;
        page = 'practice';
        showAnswer = true;
        break;
      }
      case 'review-question':
        queue = groupQuestions(topicId);
        position = Number(button.dataset.index);
        page = 'practice';
        showAnswer = Boolean(saved.answers[queue[position].id]);
        break;
      case 'question-image': showAnswer = false; break;
      case 'answer-image': showAnswer = true; break;
      case 'zoom': {
        const dialog = root.querySelector('.lb-zoom-dialog');
        const category = root.querySelector('[name="rads-visual"]:checked');
        if (category) dialog.querySelector('[data-rads-zoom]').innerHTML = radsVisualCase(Number(category.value));
        dialog.showModal();
        return;
      }
      case 'close-zoom': root.querySelector('.lb-zoom-dialog').close(); return;
      default: return;
    }
    trackView(page===previousPage && action!=='chapter');
    render();
    if (action === 'chapter') root.querySelector('[data-action="chapter"][aria-pressed=true]')?.focus();
    if (action === 'submit') {
      const feedback = root.querySelector('.lb-feedback');
      feedback?.setAttribute('tabindex', '-1');
      feedback?.focus();
    }
  });
})();
