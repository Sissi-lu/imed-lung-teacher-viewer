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
    { id: 'normal', title: '肺 CT 内常见结构', subtitle: '肺血管、支气管、肺实质与心脏', previewId: 'N13', color: 'mint', icon: 'book' },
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
  root.setAttribute('aria-label', '影像基础学习');
  document.body.append(root);

  const entry = document.createElement('button');
  entry.type = 'button';
  entry.className = 'lb-entry';
  entry.setAttribute('aria-label', '影像基础学习');
  entry.type = 'button';
  entry.classList.add('lb-tutorial-entry');
  entry.setAttribute('aria-label','新手教程——影像基础学习');
  entry.innerHTML = `${icon('book')}<span><strong>新手教程——影像基础学习</strong><small>第一次使用？先看教学示例、练习读图，再开始病例训练。</small></span><span class="lb-tutorial-cta">进入新手教程 →</span>`;
  document.querySelector('.intro').after(entry);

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
        nextBank.questions.push(...reportQuestions);
        storageKey = 'lung-lab-imaging-basics:' + nextBank.version;
        let stored;
        if(window.account){const progress=await account.request('/api/progress?key='+encodeURIComponent('learning:'+nextBank.version));stored=progress.value;accountLearningRevision=progress.revision;}
        try { if(!window.account)stored = JSON.parse(localStorage.getItem(storageKey)); } catch { /* Use a fresh attempt. */ }
        saved = tools.hydrate(nextBank, stored);
        displayNumbers = tools.createDisplayNumbers(nextBank.questions);
        bank = nextBank;
        queue = [...bank.questions];
        persist();
      } catch (error) {
        loadError = error.message || '题库载入失败，请重试。';
      } finally {
        loading = null;
      }
    })();
    return loading;
  }

  async function openLearning() {
    previousScroll = window.scrollY;
    companionHidden = companion.hidden;
    companion.hidden = true;
    app.hidden = true;
    root.hidden = false;
    page = 'overview';
    const pending = loadBank();
    render();
    await pending;
    if (!root.hidden) render();
  }
  entry.onclick = openLearning;

  function returnToWork() {
    if(window.account)saveLearning().catch(()=>{});
    root.querySelector('dialog[open]')?.close();
    root.hidden = true;
    app.hidden = false;
    companion.hidden = companionHidden;
    window.scrollTo(0, previousScroll);
    entry.focus({ preventScroll: true });
  }

  function groupQuestions(id) {
    return bank.questions.filter(question => question.group === id);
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
          <span class="lb-image-error" hidden>图像载入失败，请刷新重试。</span>
        </div>
      </figure>`;
    }).join('');
    return `<div class="lb-source-image ${compact ? 'lb-source-compact' : ''} ${question.panels.length === 1 ? 'lb-source-single' : ''}">${panels}${question.imagePlaceholder ? '<span class="lb-placeholder-label">占位图片 · 待替换</span>' : ''}</div>`;
  }

  function imageNote(question) {
    if (question.imageNote) return html(question.imageNote);
    const note = question.comparison ? '左右图为同一区域的不同显示窗' : '蓝色箭头用于定位';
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
    ['分类前核对', 'Lu-RADS', '按项目医生模板指定的分类规则，核对结节类型、尺寸和既往变化，以及该规则要求的其他信息。', '分类所需的关键信息缺失，模板里有“资料不足待评估”，应该怎么填？', '选择资料不足待评估，并明确缺少哪些信息。']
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
  const readingChecks = {
    normal:['怎样区分血管横断面和小结节？','先看结构是否沿邻层连续、分支；单张图上的圆形外观只能作为起点。'],
    lesion:['描述密度前，先找哪个参照？','对照邻近肺实质与血管。看病灶内原有结构是否仍可辨，以及有无明确实性部分。'],
    quality:['这处模糊来自病灶还是图像质量？','先比较邻近血管及胸壁边缘。多处一起模糊或重影时，先检查运动与显示窗。'],
    'report-topic-0':['图上的面板数等于结节数吗？','先核对患者、检查日期与空间位置。同一目标的不同层面或不同时相只算一个目标。'],
    'report-topic-2':['测的是整个结节，还是中央空洞？','先沿外缘走一圈，找最长两端，再找同层的垂直宽度。毫米值来自有像素间距的原始序列。'],
    'report-topic-3':['透亮区是空气、磨玻璃，还是需要进一步确认的成分？','先看有无腔壁，再看内部血管是否仍可辨。疑似脂肪或强化时，回到原始序列测量。'],
    'report-topic-4':['整体形状与边界清晰度分别怎样描述？','先退回全图判断整体形状，再放大边缘判断界面。轮廓分叶与边界清楚可以同时存在。'],
    'report-topic-5':['从结节边缘向外看，看到弧形起伏还是细线？','沿轮廓寻找凸起间的凹陷，再从边缘向肺野追踪细线。两项独立判断，细线还需连续层面排除血管。'],
    'report-topic-6':['发生变化的是胸膜、血管，还是病灶内的支气管？','先辨认结构，再追踪它与病灶的关系。贴近胸膜、牵拉裂面和血管聚拢应分别描述。'],
    'report-topic-7':['两幅图能证明变化吗？','先分清不同日期、不同窗设置与增强前后。比较时间变化需要同一目标的可比检查；判断强化需要相应扫描资料。'],
    'report-topic-8':['手里的证据能支持哪一步判断？','先记录可观察的成分、形态及尺寸，再核对模板要求。缺少既往检查或其他必要资料时应写明。']
  };
  function readingCheck(group) {
    const check=readingChecks[group];
    return check ? `<div class="lb-knowledge-row"><div><h3>辨别练习</h3><p>${check[0]}</p><details><summary>先自己判断，再看辨别依据</summary><p>${check[1]}</p></details></div></div>` : '';
  }
  const atlasLessons = [
    [[2,'从两个位置确认两个目标','先找 A 和 B 中圈出的病灶，再分别记录位置。原文说明它们位于不同部位。单靠面板数无法判断结节数。'],[12,'多发时如何选定描述对象','逐个辨认 A、B、C 中的三个目标，再选一个持续描述。测量和形态字段都应归属于选中的同一病灶。']],
    [[1,'定位左下叶','先用原文标注确认侧别，找到左下叶椭圆形结节。回到完整影像时从肺门沿叶支气管追向病灶，结合裂面验证。'],[22,'先确定左肺尖，再核实肺段','认出 A、B 是同一病灶的不同窗。原文定位于左肺尖；再用下方连续解剖图追踪段支气管，练习区分“位置靠上”和“所属肺段”。']],
    [[4,'为非圆形结节寻找测量方向','A、B 是不同病例。先在右侧各图认出三角形病灶。金线连接外缘两端，青线在同层垂直量取宽度。A 图不要把旁边胸壁算进去；B 图不要把原图的白圈当作病灶外缘。'],[19,'空洞结节量哪条边','先分清中央空洞的内缘与整个病灶的外缘。描述整个结节的径线时应围绕外轮廓；实际毫米数要回到有标尺的原始序列测量。']],
    [[18,'认识结节内的空气','先在实性病灶内找到中央低密度空洞，再沿空洞壁观察。空洞与磨玻璃成分的观察依据不同。'],[14,'从低密度区想到需要的证据','纵隔窗可见结节内密度较低的区域。原文结合 CT 值辨认脂肪；截图只够观察相对亮暗，不能读出可靠 HU 数值。']],
    [[7,'沿轮廓辨认分叶','沿结节外缘走一圈，寻找相邻弧形隆起间的凹陷。分别记录轮廓形状和边界是否容易辨认。'],[8,'切换窗设置后再看边缘','先在 A 图描出分叶轮廓，再对照 B 图观察内部。两个面板是不同窗设置下的同一病灶。']],
    [[11,'识别向外的毛刺','先找病灶主体，再从边缘向外追细线。完整 CT 上应连续翻片，排查穿过病灶的血管。'],[25,'区分外缘毛刺与内部透亮区','先观察从边缘伸出的线影，再回到病灶中央寻找小透亮区。写报告时将外缘与内部特征分开描述。']],
    [[20,'观察邻近裂面的变形','从病灶移向附近叶间裂，追踪裂面是否向病灶方向偏移。描述牵拉需要观察形变。'],[28,'追踪邻近血管','先在 A 找目标，再看 B 的最大密度投影图追踪向病灶聚拢的血管。写下你观察到的空间关系。']],
    [[5,'先把两次检查配对','A、B 为同一目标的前后检查。先核对部位，再比较大小；判断变化需要可比较的层面与测量方法。'],[27,'对比同一位置的形态变化','按原图顺序对照两幅影像，关注含气部分与周围软组织。随访时除了尺寸，也要描述形态变化。']],
    [[24,'先列证据再分类','观察结节内分支状含气影，记录空气支气管征。再列出模板要求的尺寸、成分等信息，核实是否足以分类。'],[26,'识别资料不足的情况','先看病灶内部的小透亮区。单一形态征象不足以独立决定分类；记录已知信息，再核对分类体系和所需资料。']]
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
    ['0','评估未完成',null,'图像范围不足，部分肺未能评价。先补齐检查，才能评估全肺。'],
    ['1','阴性',16,'观察图 B 的粗大爆米花样钙化。题设：这是一处具有典型良性钙化的结节，全肺无其他需分级发现。'],
    ['2','良性或惰性表现',2,'看原图 A 的淡影。题设：基线纯磨玻璃结节平均径 20 mm，低于 30 mm。'],
    ['3','可能良性',6,'看实性结节的密度。题设：基线普通实性结节平均径 7 mm，达到 6 mm、未到 8 mm。'],
    ['4A','可疑',2,'看原图 B 内较密的部分。题设：基线部分实性结节整体 10 mm、实性成分 7 mm，按实性成分所在区间归 4A。'],
    ['4B','高度可疑',7,'看图中的实性病灶。题设：基线普通实性结节平均径 16 mm，达到 15 mm。'],
    ['4X','有额外可疑征象',11,'沿病灶边缘找向外放射的毛刺。题设：结节已符合 3 或 4 类，明显毛刺进一步增加怀疑程度。']
  ];
  function radsVisualGallery() {
    return `<section class="lb-rads-gallery" aria-label="Lung-RADS v2022 分类图例">
      <p>切换类别看图。CT 用来识别征象，尺寸和时相以题设为准。</p>
      <div class="lb-rads-tabs">${radsVisualCases.map(([code],i)=>`<label><input type="radio" name="rads-visual" value="${i}" ${i===0?'checked':''}> ${code}</label>`).join('')}</div>
      <div data-rads-visual>${radsVisualCase(0)}</div>
    </section>`;
  }
  function radsVisualCase(index) {
    const [code,title,n,reason]=radsVisualCases[index];
    const image=n ? compareImages([[n,n===16||code==='4A'?1:0,title]]) :
      `<div class="lb-rads-coverage" role="img" aria-label="示意图：扫描覆盖不完整"><span>已扫描区域</span><span>部分肺未覆盖</span></div>`;
    return `<h3>${code} 类 · ${title}</h3>${image}<p>${reason}</p>`;
  }
  root.addEventListener('change',event=>{
    if (event.target.name==='rads-visual') root.querySelector('[data-rads-visual]').innerHTML=radsVisualCase(Number(event.target.value));
  });

  function radsCategoryGuide() {
    return `<section class="lb-rads-guide" aria-labelledby="rads-categories">
      <h2 id="rads-categories">先认识每一类 · ACR Lung-RADS v2022</h2>
      <p>先确认能否完成评估，再看结节类型和时相。基线是首次筛查；新发是前次没有、本次出现。下表的普通实性和纯磨玻璃结节用平均径，部分实性分别看整体平均径和实性成分。尺寸均为毫米（mm）。</p><p><strong>平均径 =（长径 + 垂直短径）÷ 2。</strong> 两条径线在同一能反映结节大小的平面测量，按 v2022 分别记录到 0.1 mm，平均径也报告到 0.1 mm。例如，长径 8.0 mm、短径 6.0 mm，查表用平均径 7.0 mm。部分实性结节要分别计算<strong>整个结节</strong>和<strong>实性成分</strong>的平均径。</p>
      <div class="lb-rads-table"><table>
        <caption>常见肺实质结节的分类条件</caption>
        <thead><tr><th scope="col">类别</th><th scope="col">普通实性</th><th scope="col">部分实性</th><th scope="col">纯磨玻璃</th></tr></thead>
        <tbody>
          <tr><th scope="row">2 · 良性或惰性表现</th><td>基线 &lt;6；新发 &lt;4。</td><td>基线整体 &lt;6。</td><td>&lt;30；或 ≥30 且稳定或缓慢增长。</td></tr>
          <tr><th scope="row">3 · 可能良性</th><td>基线 ≥6 且 &lt;8；新发 ≥4 且 &lt;6。</td><td>基线整体 ≥6、实性成分 &lt;6；或新发且整体 &lt;6。</td><td>基线或新发 ≥30。</td></tr>
          <tr><th scope="row">4A · 可疑</th><td>基线 ≥8 且 &lt;15；新发 ≥6 且 &lt;8；或已增长且当前 &lt;8。</td><td>基线整体 ≥6、实性成分 ≥6 且 &lt;8；或新出现或增大的实性成分 &lt;4。</td><td>若出现实性成分，转查部分实性规则。</td></tr>
          <tr><th scope="row">4B · 高度可疑</th><td>基线 ≥15；或新发或增长且当前 ≥8。</td><td>基线实性成分 ≥8；或新出现或增大的实性成分 ≥4。</td><td>若出现实性成分，转查部分实性规则。</td></tr>
        </tbody>
      </table></div>
      <dl>
        <dt><b>0 · 评估未完成</b></dt><dd>正调取既往片以完成对比，或部分肺无法评价。某些影像表现提示炎症或感染时也可归 0，按原表条件处理。首次筛查没有既往片，仍可按基线规则评估。</dd>
        <dt><b>1 · 阴性</b></dt><dd>未见肺结节，或只有具典型良性特征的结节，例如含脂肪或呈典型良性钙化。</dd>
        <dt><b>4X · 有额外可疑征象</b></dt><dd>先符合 3 类或 4 类，再发现进一步提高怀疑程度的征象，例如明显毛刺或可疑淋巴结。</dd>
        <dt><b>S · 附加标记</b></dt><dd>用于与肺癌无关、具有或可能具有临床意义的发现，可附加在分类后面。</dd>
      </dl>
      <p>贴胸膜结节、气道结节、非典型肺囊肿以及随访后的升降级有专门条款。多次检查缓慢增长的实性或部分实性结节也需核对 4B 条款。</p>
      <p>本站原 Lu-RADS 表单另有 4C、5 和“资料不足待评估”等选项。上面的分级只适用于 ACR v2022 教学示例。</p>
      <a href="https://healthcare.mgb.org/lung/rads.pdf#page=1" target="_blank" rel="noopener">查阅完整 ACR v2022 分类表及附注</a>
    </section>`;
  }
  const compareLessons = {
    'report-topic-8': {
      objective:'ACR Lung-RADS v2022 · 按类型、时相与尺寸分类',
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
    const cases = entries.map(([n,objective,explanation],i)=>({
      id:group+'-example-'+i, number:String(i+1).padStart(2,'0'), atlas:[n], objective, explanation, measurement:group==='report-topic-2',
      imageNote:'先按观察提示定位，再放大对照原图。',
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
  reportLessons.forEach(([title,subtitle],i)=>{
    if (i===5) return;
    topics.push({id:'report-topic-'+i,title:i===4?'形态与边缘征象':title,subtitle:i===4?'整体形状、边界、分叶与毛刺':subtitle,color:'mint',icon:'book',cover:covers[i]});
  });
  function overview() {
    const result = tools.summarize(bank.questions, saved.answers);
    return `<div class="lb-overview-top">
      <div class="lb-hero">
        <h1 tabindex="-1">新手教程<span>。</span><br>影像基础学习</h1>
        <p>先从胸部 CT 找到正常结构，再辨认结节，最后把观察结果写进结构化报告。</p>
        <div class="lb-hero-actions"><button class="lb-button" data-action="topic" data-topic="normal">从常见结构学起 ${icon('arrow')}</button><span>${topics.length} 个主题 · ${result.total} 道练习</span></div>
        <div class="lb-hero-art" aria-hidden="true"><div class="lb-orbit"></div><div class="lb-art-frame">${icon('book')}</div><span class="lb-art-star">✦</span></div>
      </div>
      <aside class="lb-progress-card">
        <h2>你的学习足迹</h2>
        <div class="lb-ring" style="--progress:${result.answered / result.total * 100}%"><div><strong>${result.answered}<small> / ${result.total}</small></strong><span>已提交练习</span></div></div>
        <div class="lb-progress-caption"><span>知识卡片已浏览</span><b>${saved.viewed.length} / ${topics.length}</b></div>
        <p>${storageAvailable ? (window.account?'进度自动保存到当前账号':'进度保存在当前浏览器') : '本次进度保留在当前页面'}</p>
      </aside>
    </div>
    ${[
      ['先认识，再判断','先辨认正常结构、常见病灶和图像质量问题。',topics.slice(0,3)],
      ['从观察到报告','按定位、测量、形态和分类等主题学习，再进入各组练习。',topics.slice(3)]
    ].map(([title,description,group])=>`<section class="lb-tutorial-section">
    <div class="lb-section-title"><div><h2>${title}</h2><p>${description}</p></div></div>
    <div class="lb-topic-grid lb-bank-topics">${group.map((topic) => {
      const index=topics.indexOf(topic);
      const questions = groupQuestions(topic.id);
      const progress = tools.summarize(questions, saved.answers);
      return `<button class="lb-topic lb-${topic.color}" data-action="topic" data-topic="${topic.id}">
        <div class="lb-topic-top"><span class="lb-topic-symbol">${icon(topic.icon)}</span><span class="lb-topic-number">${String(index+1).padStart(2,'0')}</span></div>
        ${topic.id.startsWith('report-topic-') ? atlasImage(topic.cover, true) : studyImage(questions.find(question => question.id === topic.previewId) || questions[0], false, true)}
        <h3>${topic.title}</h3><p>${topic.subtitle}</p>
        <div class="lb-topic-foot"><span>${progress.answered} / ${questions.length} 题已完成</span><span aria-hidden="true">↗</span></div>
      </button>`;
    }).join('')}</div></section>`).join('')}`;
  }

  function detail() {
    const topic = topics.find(item => item.id === topicId);
    const questions = groupQuestions(topicId);
    const examples = learningExamples(topicId);
    const example = examples[exampleIndex] || examples[0];
    const focused = ['report-topic-2','report-topic-3','report-topic-4','report-topic-8'].includes(topicId);
    return `<button class="lb-text-button" data-action="overview">← 全部学习主题</button>
      <div class="lb-section-title"><div><h1 tabindex="-1">${topic.title}</h1><p>${topic.subtitle}</p></div></div>

      <div class="lb-detail-grid ${focused ? 'lb-focused-lesson' : ''}">
        <div class="lb-image-panel">
          <label class="lb-example-picker">学习示例<select id="learningExamplePicker" aria-label="选择学习示例">${examples.map((question, index) => `<option value="${index}" ${question.id === example.id ? 'selected' : ''}>${question.number || displayNumbers[question.id]} · ${html(question.objective)}</option>`).join('')}</select></label>
          <div class="lb-image-header"><span>示例讲解 · ${example.number || displayNumbers[example.id]}</span><button class="lb-text-button" data-action="zoom">⤢ 放大查看</button></div>
          ${example.classification ? radsVisualGallery() : studyImage(example, true)}
          <div class="lb-image-footer"><span>${imageNote(example)}</span></div>${imageCredit(example)}
        </div>
        <div class="lb-detail-copy">
          <div class="lb-topic-symbol lb-${topic.color}">${icon(topic.icon)}</div>
          <h2>${html(example.objective)}</h2>
          ${example.classification ? `<details open><summary>各类判定规则与测量口径</summary>${radsCategoryGuide()}</details>` : ""}
          ${example.branchLesson ? `<p data-slice-hint>${sliceHint()}</p>${bronchialDiagram(example)}` : ""}
          <div class="lb-knowledge-row"><div><h3>${example.figure ? "示例答案" : "观察提示"}</h3><p>${example.figure ? html(optionText(example,example.answer))+"。 " : ""}${html(example.explanation)}</p></div></div>
          ${example.measurement ? measurementGuide() : ""}

          ${example.classification ? '<p>先在右侧选类别，看图上相应特征，再读题设为什么归到这类。S 是附加标记。</p>' : ""}
          ${readingCheck(topicId)}
          ${example.caseAnswer ? `<details><summary>查看定位答案与辨认依据</summary><p><strong>${example.caseAnswer}</strong></p><p>${example.caseReason}</p></details>` : ""}
          ${topicId === "report-topic-1" ? anatomyGuide : ""}<button class="lb-button" data-action="topic-practice">进入本组练习 · ${questions.length} 题 ${icon('arrow')}</button>
        </div>
      </div>`;
  }

  function practice() {
    const question = queue[position];
    const answer = saved.answers[question.id];
    selected = answer || null;
    const options = orderedOptions(question);
    const referenceIndex = options.findIndex(option => option.id === question.answer);
    const matches = answer === question.answer;
    const progress = tools.summarize(queue, saved.answers);
    return `<div class="lb-section-title"><div><h1 tabindex="-1">看图练习</h1><p>${topics.find(topic => topic.id === question.group).title}</p></div><button class="lb-text-button" data-action="overview">返回学习概览 ↗</button></div>
      <div class="lb-quiz-progress"><span>第 <b>${position + 1}</b> / ${queue.length} 题</span><div role="progressbar" aria-label="练习进度" aria-valuemin="0" aria-valuemax="${queue.length}" aria-valuenow="${progress.answered}"><i style="width:${progress.answered / queue.length * 100}%"></i></div><span>${progress.answered} 题已提交</span></div>
      <div class="lb-quiz-grid">
        <div class="lb-image-panel">
          <div class="lb-image-header"><span>${displayNumbers[question.id]} · ${question.imagePlaceholder ? '占位图' : showAnswer ? '答案图' : '题图'}</span><button class="lb-text-button" data-action="zoom">⤢ 放大查看</button></div>
          ${answer ? `<div class="lb-image-tabs"><button data-action="question-image" aria-pressed="${!showAnswer}">查看题图</button><button data-action="answer-image" aria-pressed="${showAnswer}">查看答案图</button></div>` : ''}
          ${studyImage(question, Boolean(answer) && showAnswer)}
          <div class="lb-image-footer"><span>${imageNote(question)}</span></div>${imageCredit(question)}
        </div>
        <div class="lb-question-panel">
          <h2 id="lbQuestionTitle">${html(question.prompt)}</h2>
          <fieldset class="lb-options" aria-labelledby="lbQuestionTitle" ${answer || question.imagePlaceholder ? 'disabled' : ''}>
            <legend class="lb-sr-only">请选择一个答案</legend>
            ${options.map((option, index) => `<label class="lb-option ${answer === option.id ? 'is-selected' : ''} ${answer && option.id === question.answer ? 'is-reference' : ''}">
              <input type="radio" name="lb-answer" value="${html(option.id)}" ${answer === option.id ? 'checked' : ''}>
              <span class="lb-option-letter">${'ABCD'[index]}</span><span>${html(option.text)}</span><span class="lb-option-dot"></span>
            </label>`).join('')}
          </fieldset>
          ${question.imagePlaceholder ? `<div class="lb-feedback" role="status"><span>${icon('image')}</span><div><strong>图片待补充</strong><p>当前图片用于版式预览，补充对应影像后开放作答。</p></div></div><button class="lb-button" data-action="next">${position === queue.length - 1 ? '查看练习小结' : '下一题'} ${icon('arrow')}</button>` : answer ? `<div class="lb-feedback ${matches ? 'lb-matched' : 'lb-needs-review'}" role="status"><span>${matches ? icon('check') : '↻'}</span><div>
            <strong>${matches ? '回答正确' : '再观察一次'}</strong>
            <p>你的选择为 ${html(optionText(question, answer))}。<br>正确答案为 ${'ABCD'[referenceIndex]} · ${html(optionText(question, question.answer))}。</p>
            <p>${html(question.explanation)}</p>
          </div></div>
          <div class="lb-question-actions"><button class="lb-text-button" data-action="reanswer">重新作答</button><button class="lb-button" data-action="next">${position === queue.length - 1 ? '查看练习小结' : '下一题'} ${icon('arrow')}</button></div>`
            : `<button class="lb-button lb-submit" data-action="submit" disabled>提交答案 ${icon('arrow')}</button>`}
        </div>
      </div>
      <div class="lb-question-bottom"><button class="lb-text-button" data-action="previous" ${position === 0 ? 'disabled' : ''}>← 上一题</button><button class="lb-text-button" data-action="overview">保存进度，稍后继续 ↗</button></div>`;
  }

  function summary() {
    const result = tools.summarize(queue, saved.answers);
    return `<div class="lb-summary">
      <div class="lb-summary-icon">${icon('check')}</div><h1 tabindex="-1">练习小结</h1>
      <div class="lb-summary-stats">
        <div><strong>${result.answered}<small> / ${result.total}</small></strong><span>本组已提交</span></div>
        <div><strong>${result.correct}<small> / ${result.answered}</small></strong><span>答对题目</span></div>
        <div><strong>${result.wrong.length}</strong><span>待回顾题目</span></div>
      </div>
      <div class="lb-summary-actions">
        <button class="lb-button lb-outline" data-action="review-wrong" ${result.wrong.length ? '' : 'disabled'}>回顾待复习题</button>
        <button class="lb-button lb-outline" data-action="restart">重做本组</button>
        <button class="lb-button" data-action="work">返回影像工作台 ${icon('arrow')}</button>
      </div>
    </div>
    <div class="lb-section-title"><h2>回顾作答</h2><button class="lb-text-button" data-action="overview">回到学习概览 ↗</button></div>
    <div class="lb-review-grid">${queue.map((question, index) => {
      const answer = saved.answers[question.id];
      const status = question.imagePlaceholder ? '图片待补充' : answer ? answer === question.answer ? '回答正确' : '待回顾' : '尚未作答';
      return `<button class="lb-review-card" data-action="review-question" data-index="${index}"><span class="lb-review-number">${displayNumbers[question.id]}</span><div><strong>${html(question.objective)}</strong><small>${status}</small></div><span>↗</span></button>`;
    }).join('')}</div>`;
  }

  function render() {
    const step = page === 'practice' ? 1 : page === 'summary' ? 2 : 0;
    const skinOptions = document.querySelector('#skinPicker')?.innerHTML;
    let content;
    if (!bank) {
      content = `<div class="lb-summary"><h1 tabindex="-1">${loadError ? '题库暂时无法打开' : '正在载入题库'}</h1><p>${html(loadError || '请稍候…')}</p>${loadError ? '<button class="lb-button" data-action="retry">重新载入</button>' : ''}</div>`;
    } else {
      content = page === 'overview' ? overview() : page === 'detail' ? detail() : page === 'practice' ? practice() : summary();
    }
    const current = bank && (page === 'practice' ? queue[position] : learningExamples(topicId)[exampleIndex] || learningExamples(topicId)[0]);
    root.innerHTML = `<div class="lb-shell">
      <div class="lb-topbar">
        <button class="lb-back" data-action="work">← <span>返回影像工作台</span></button><span class="lb-topbar-title">${icon('book')} 影像基础学习</span>
        <div class="lb-topbar-actions">${skinOptions ? `<label class="skin-picker lb-skin-picker">🎨 <select id="learningSkinPicker" aria-label="学习界面皮肤">${skinOptions}</select></label>` : ''}</div>
      </div>
      <div class="lb-body">
        <nav class="lb-breadcrumb" aria-label="学习导航"><button data-action="overview">学习中心</button><span>/</span><span>${page === 'detail' ? topics.find(topic => topic.id === topicId).title : ['学习概览', '看图练习', '练习小结'][step]}</span></nav>
        <div class="lb-stage-nav" aria-label="学习流程">${['基础认知', '看图练习', '练习小结'].map((label, index) => `<button data-action="${['overview', 'practice', 'summary'][index]}" ${step === index ? 'aria-current="step"' : ''} ${bank ? '' : 'disabled'}><span>${String(index + 1).padStart(2, '0')}</span>${label}</button>`).join('')}</div>
        ${content}
        <div class="lb-footer"><span>◈ LUNG LAB <span>/</span> 影像基础学习</span></div>
      </div>
    </div>
    ${current ? `<dialog class="lb-zoom-dialog" aria-label="教学图像预览"><div class="lb-image-header"><strong>${current.number || displayNumbers[current.id]} · ${current.imagePlaceholder ? '占位图' : (current.atlas || current.branchLesson) ? '学习示例' : page === 'detail' || showAnswer ? '答案图' : '题图'}</strong><button class="lb-text-button" data-action="close-zoom" autofocus>关闭 ✕</button></div>${studyImage(current, page === 'detail' || showAnswer)}</dialog>` : ''}`;
    const picker = root.querySelector('#learningSkinPicker');
    if (picker) picker.value = document.body.dataset.skin;
    window.scrollTo(0, 0);
    root.querySelector('h1')?.focus({ preventScroll: true });
  }

  function startPractice(group) {
    queue = group ? groupQuestions(group) : [...bank.questions];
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
    if (event.target.id === 'learningSkinPicker') {
      setSkin(event.target.value);
      return;
    }
    if (event.target.id === 'learningExamplePicker') {
      exampleIndex = Number(event.target.value);
      resetSegmentExample();
      render();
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
    if (action === 'work') { returnToWork(); return; }
    if (action === 'retry') {
      const pending = loadBank();
      render();
      await pending;
      if (!root.hidden) render();
      return;
    }
    if (!bank) return;
    switch (action) {
      case 'overview': page = 'overview'; break;
      case 'topic':
        topicId = button.dataset.topic;
        exampleIndex = 0;
        resetSegmentExample();
        page = 'detail';
        if (!saved.viewed.includes(topicId)) { saved.viewed.push(topicId); persist(); }
        break;
      case 'topic-practice': startPractice(topicId); break;
      case 'practice': startPractice(); break;
      case 'summary':
        if (!queue.length) queue = [...bank.questions];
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
      case 'restart':
        queue.forEach(question => {
          delete saved.answers[question.id];
          delete saved.optionOrder[question.id];
        });
        saved = tools.hydrate(bank, saved);
        persist();
        position = 0;
        showAnswer = false;
        page = 'practice';
        break;
      case 'review-wrong': {
        const wrong = tools.summarize(queue, saved.answers).wrong;
        queue = queue.filter(question => wrong.includes(question.id));
        position = 0;
        page = 'practice';
        showAnswer = true;
        break;
      }
      case 'review-question':
        position = Number(button.dataset.index);
        page = 'practice';
        showAnswer = Boolean(saved.answers[queue[position].id]);
        break;
      case 'question-image': showAnswer = false; break;
      case 'answer-image': showAnswer = true; break;
      case 'zoom': root.querySelector('dialog').showModal(); return;
      case 'close-zoom': root.querySelector('dialog').close(); return;
      default: return;
    }
    render();
  });
})();
