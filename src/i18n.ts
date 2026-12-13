// Interface language. English text is the key; KO gives the Korean for it.
// In a template, {x} is a value and {x:을} the value with the particle that fits it (을/를, 이/가, 은/는, 와/과, 으로/로).

export type Lang = 'en' | 'ko';

const KEY = 'chem-sandbox:lang';

function initial(): Lang {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'en' || v === 'ko') return v;
  } catch {
    /* no storage */
  }
  return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('ko') ? 'ko' : 'en';
}

let lang: Lang = typeof window === 'undefined' ? 'en' : initial();
const listeners = new Set<() => void>();

export const getLang = () => lang;

export function setLang(l: Lang) {
  if (l === lang) return;
  lang = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* kept for this visit only */
  }
  if (typeof document !== 'undefined') document.documentElement.lang = l;
  for (const f of listeners) f();
}

export const subscribeLang = (f: () => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

// ---- Korean particles ----

/** Final consonant index of how a word ends when read aloud: 0 none, 8 is ㄹ. */
function finalOf(word: string): number {
  const s = word.replace(/[\s)\]}.,]+$/, '');
  if (!s) return 0;
  const ch = s[s.length - 1];
  const c = ch.charCodeAt(0);
  if (c >= 0xac00 && c <= 0xd7a3) return (c - 0xac00) % 28;
  if (/\d/.test(ch)) {
    const digits = /\d+$/.exec(s)![0];
    const n = digits.replace(/^0+(?=\d)/, '');
    if (n === '0') return 21; // 영
    const zeros = /0*$/.exec(n)![0].length;
    if (zeros === 0) return [21, 8, 0, 16, 0, 0, 1, 8, 8, 0][+n[n.length - 1]]; // 영 일 이 삼 사 오 육 칠 팔 구
    if (zeros === 1) return 17; // 십
    if (zeros === 2) return 1; // 백
    return 4; // 천, 만
  }
  // Latin letters as read in Korean: L 엘, M 엠, N 엔, R 알
  const up = ch.toUpperCase();
  if (up === 'L' || up === 'R') return 8;
  if (up === 'M') return 16;
  if (up === 'N') return 4;
  return 0;
}

const PARTICLE: Record<string, [string, string]> = {
  을: ['을', '를'],
  를: ['을', '를'],
  이: ['이', '가'],
  가: ['이', '가'],
  은: ['은', '는'],
  는: ['은', '는'],
  과: ['과', '와'],
  와: ['과', '와'],
};

/** The word followed by the particle that fits it. */
export function josa(word: string, p: string): string {
  const f = finalOf(word);
  if (p === '로' || p === '으로') return word + (f && f !== 8 ? '으로' : '로');
  const pair = PARTICLE[p];
  return pair ? word + (f ? pair[0] : pair[1]) : word + p;
}

// ---- lookup ----

export function t(en: string, vars?: Record<string, string | number>): string {
  const text = lang === 'ko' ? (KO[en] ?? en) : en;
  if (!vars) return text;
  return text.replace(/\{(\w+)(?::([^}]+))?\}/g, (_, k: string, p?: string) => {
    const v = String(vars[k] ?? '');
    return p && lang === 'ko' ? josa(v, p) : v;
  });
}

const KO: Record<string, string> = {
  // apparatus
  Glassware: '유리 기구',
  Volumetric: '부피 측정',
  Devices: '장치',
  Beaker: '비커',
  'Erlenmeyer flask': '삼각 플라스크',
  'Round-bottom flask': '둥근바닥 플라스크',
  'Test tube': '시험관',
  'Evaporating dish': '증발 접시',
  'Graduated cylinder': '눈금실린더',
  'Volumetric flask': '부피 플라스크',
  'Volumetric pipette': '홀피펫',
  Dropper: '스포이트',
  'Burette on stand': '뷰렛',
  'Electronic balance': '전자저울',
  'Hot plate stirrer': '가열 교반기',
  'Heating mantle': '가열 맨틀',
  'Condenser on stand': '냉각기',
  'Thermometer probe': '온도계',
  'pH probe': 'pH 측정기',
  'Gas syringe': '기체 주사기',
  'Liebig 300 mm': '리비히 300 mm',
  'Object {n}': '물체 {n}',
  Instruments: '분석 기기',
  Cuvette: '큐벳',
  Calorimeter: '열량계',
  'Water bath': '항온 수조',
  'Ice bath': '얼음 수조',
  Centrifuge: '원심분리기',
  'Filter funnel on stand': '거름 장치',
  Paper: '거름종이',
  Buchner: '뷰흐너',
  'Conductivity probe': '전기 전도도 측정기',
  Spectrophotometer: '분광광도계',
  Turbidimeter: '탁도계',
  Polarimeter: '편광계',
  Refractometer: '굴절계',
  '1 dm cell': '1 dm 셀',
  '15 to 95 °C': '15~95 °C',
  '340 to 900 nm': '340~900 nm',
  '0 to 4000 NTU': '0~4000 NTU',
  'nD 1.3 to 1.7': 'nD 1.3~1.7',
  Set: '설정',
  Bath: '수조',
  Speed: '회전 속도',
  Wavelength: '파장',
  Blank: '바탕 보정',
  Peak: '최대 흡수',
  'Fill the cell': '셀을 채워 주세요',

  // chemicals
  Apparatus: '기구',
  Chemicals: '시약',
  Solutions: '용액',
  Liquids: '액체',
  Solids: '고체',
  Indicators: '지시약',
  Gases: '기체',
  Phenolphthalein: '페놀프탈레인',
  'Methyl orange': '메틸 오렌지',
  'Bromothymol blue': '브로모티몰 블루',
  Universal: '만능 지시약',
  'Zn powder': 'Zn 가루',
  'H2SO4 conc.': '진한 H2SO4',
  // substances the user defines
  'My substances': '내 물질',
  'Deleted substance': '지운 물질',
  'Edit substances': '내 물질 편집',
  'New substance': '새 물질',
  'No substances': '물질 없음',
  'Substance {n}': '물질 {n}',
  'Start from': '예시에서 시작',
  'Delete with {n} steps': '{n}개 단계와 함께 삭제',
  Formula: '화학식',
  'Formula not recognised': '화학식을 읽을 수 없습니다',
  'Molar mass': '몰질량',
  'Pure substance': '순물질',
  State: '상태',
  Solid: '고체',
  Liquid: '액체',
  Density: '밀도',
  Colour: '색',
  'In water': '물에서',
  Dissolves: '녹는 정도',
  'Mixes fully': '완전히 섞임',
  'Up to a limit': '용해도까지',
  'Does not dissolve': '녹지 않음',
  Solubility: '용해도',
  'g per 100 g water': 'g / 물 100 g',
  'Heat of solution': '용해열',
  'View only: save a copy to change it': '보기 전용입니다. 바꾸려면 사본으로 저장하세요',
  'Could not make a link': '링크를 만들지 못했습니다',
  'Anyone with this link can watch it': '이 링크가 있으면 누구나 볼 수 있습니다',
  'Making a link': '링크 만드는 중',
  'Link taken down': '링크를 내렸습니다',
  'Could not take the link down': '링크를 내리지 못했습니다',
  'Stop sharing': '공유 중지',
  'Link copied': '링크를 복사했습니다',
  'Select the link and copy it': '링크를 선택해 복사하세요',
  'Copy link': '링크 복사',
  'Sign in with Google to share a link': '링크로 공유하려면 Google로 로그인하세요',
  'Share link': '링크로 공유',
  'Sign in did not finish': '로그인하지 못했습니다',
  'Sign in with Google': 'Google로 로그인',
  'Save to the cloud and share links': '클라우드 저장과 링크 공유',
  'Not saved to the cloud. Try again': '클라우드에 저장하지 못했습니다. 다시 시도',
  'Saving to the cloud': '클라우드에 저장 중',
  'Saved to the cloud': '클라우드에 저장됨',
  'Sign out': '로그아웃',
  'Shared by {name}, view only': '{name} 님이 공유한 실험, 보기 전용',
  'View only': '보기 전용',
  'Save a copy': '사본 저장',
  'Change it first to save it, then share': '바꿔서 저장한 뒤 공유할 수 있습니다',
  'Share links do not work on this copy of the app': '이 앱에서는 공유 링크를 열 수 없습니다',
  'This link does not work any more': '더 이상 열 수 없는 링크입니다',
  'Specific rotation': '비선광도',
  Fructose: '과당',
  Glucose: '포도당',
  Urea: '요소',
  Glycerol: '글리세롤',
  Naphthalene: '나프탈렌',
  'Sulfur dioxide': '이산화 황',
  Chlorine: '염소',
  Methane: '메테인',
  Hydrogen: '수소',
  Oxygen: '산소',
  Nitrogen: '질소',
  'Carbon dioxide': '이산화 탄소',
  'Ammonia gas': '암모니아 기체',
  drops: '방울',
  Phph: '페놀프탈레인',
  MO: '메틸 오렌지',
  BTB: '브로모티몰 블루',
  Univ: '만능 지시약',

  // top bar
  'Main menu': '메인 메뉴',
  'Open JSON': 'JSON 열기',
  'Export JSON': 'JSON 내보내기',
  Reactions: '반응',
  'Undo  Ctrl Z': '실행 취소  Ctrl Z',
  'Redo  Ctrl Y': '다시 실행  Ctrl Y',
  'Rotate  R': '돌리기  R',
  'Duplicate  Ctrl D': '복제  Ctrl D',
  'Remove  Del': '치우기  Del',
  'Zoom out  -': '축소  -',
  'Zoom in  +': '확대  +',

  // scenes and timeline
  'Scene {n}': '장면 {n}',
  'New scene': '새 장면',
  'Delete scene': '장면 삭제',
  'To start': '처음으로',
  Play: '재생',
  Pause: '일시정지',
  'Zoom timeline out': '타임라인 축소',
  'Zoom timeline in': '타임라인 확대',

  // status bar
  'Click the vessel the tube goes to': '관을 이을 용기를 누르세요',
  '{n} step skipped': '{n}단계 건너뜀',
  '{n} steps skipped': '{n}단계 건너뜀',
  '{n} of {m} selected': '{m}개 중 {n}개 선택',
  '{n} objects': '물체 {n}개',
  '{n} object': '물체 {n}개',

  // inspector
  Properties: '속성',
  Scene: '장면',
  '{n} selected': '{n}개 선택',
  Volume: '부피',
  Mass: '질량',
  Temp: '온도',
  Boiling: '끓는 중',
  'Spilled {v} mL': '{v} mL 넘침',
  Full: '가득 참',
  Dissolved: '용해된 물질',
  Undissolved: '녹지 않은 물질',
  Solvent: '용매',
  Water: '물',
  'Gas released': '발생한 기체',
  Tubes: '관',
  'To {x}': '{x:로}',
  'From {x}': '{x}에서',
  'Remove tube': '관 빼기',
  'Pick a vessel': '용기 고르기',
  'Connect tube': '관 연결',
  On: '놓인 곳',
  Reading: '측정값',
  Tare: '영점',
  Heat: '가열',
  Stir: '교반',
  'Stir on': '켬',
  'Stir off': '끔',
  Plate: '판 온도',
  Flow: '유량',
  Read: '눈금',
  Gas: '기체',
  Reset: '초기화',
  Empty: '비우기',
  'Glass {g} g': '유리 {g} g',
  Guide: '안내',
  Steps: '단계',
  'Drag apparatus onto the bench': '기구를 실험대로 끌어오세요',
  'Tap apparatus on the shelf, then the bench': '기구를 고른 뒤 실험대를 누르세요',
  'Step {n}': '{n}단계',
  'Delete step': '단계 삭제',

  // amount prompt
  Add: '넣기',
  Pour: '붓기',
  Draw: '빨아올리기',
  Dispense: '내보내기',
  'Into {x}': '{x}에',
  '{a} into {b}': '{a}에서 {b:로}',
  'Max {n}': '최대 {n}',
  Cancel: '취소',

  // reaction editor
  Species: '화학종',
  Find: '찾기',
  Remove: '빼기',
  'Add species': '화학종 추가',
  Name: '이름',
  Reactants: '반응물',
  Products: '생성물',
  Rate: '속도',
  'at 25 °C': '25 °C 기준',
  Check: '확인',
  Balanced: '균형 맞음',
  'Mass off by {v} g/mol': '질량 {v} g/mol 차이',
  'Charge off by {v}': '전하 {v} 차이',
  'Gases can only be products': '기체는 생성물에만 넣을 수 있습니다',
  'Close  Esc': '닫기  Esc',
  Close: '닫기',
  'Tap the bench to place it': '놓을 곳을 실험대에서 누르세요',
  More: '더 보기',
  'Name on bench': '이름 표시',
  'Contents on bench': '내용물 표시',
  'Whole experiment': '실험 전체',
  'Play through': '전체 재생',
  Scenes: '장면',
  'What to do in this scene': '이 장면에서 할 일',
  Public: '공개',
  'Equilibrium': '평형',
  'none': '없음',
  'A gas leaves, so this one does not run back': '기체가 빠져나가므로 역반응은 일어나지 않습니다',
  'Runs back at k/K and stops where Q = K': '역반응 속도 상수 k/K, Q = K에서 멈춤',
  'Empty: runs forward only': '비워 두면 정반응만 일어납니다',
  'Order': '차수',
  'Choose your ID': '아이디 정하기',
  'Later': '나중에',
  'Your ID is {id}': '아이디가 {id}로 정해졌습니다',
  'Could not set the ID': '아이디를 정하지 못했습니다',
  'Lower-case letters, digits and _, 3 to 20': '영문 소문자, 숫자, _ 로 3~20자',
  'Checking': '확인 중',
  'Free to use': '쓸 수 있는 아이디입니다',
  'Someone has this ID': '이미 누가 쓰는 아이디입니다',
  'Could not check. Try again': '확인하지 못했습니다. 다시 해 보세요',
  'It shows beside your name in the gallery and the member list. It cannot be changed later': '갤러리와 구성원 목록에서 이름 옆에 보입니다. 한 번 정하면 바꿀 수 없습니다',
  'Use this ID': '이 아이디로 정하기',
  'Choose your ID before posting': '갤러리에 올리려면 먼저 아이디를 정하세요',
  'Find by title, name or ID': '제목, 이름, 아이디로 찾기',
  'Find a name or ID': '이름이나 아이디로 찾기',
  'Unpin': '고정 풀기',
  'Pin to the top': '맨 위에 고정',
  'Could not change the gallery': '갤러리를 바꾸지 못했습니다',
  'Find by title or name': '제목이나 이름으로 찾기',
  'Nothing matches': '맞는 실험이 없습니다',
  'All': '전체',
  'Gallery': '갤러리',
  'Members': '구성원',
  'Post to the gallery': '갤러리에 올리기',
  'Posted to the gallery': '갤러리에 올렸습니다',
  'Gallery post brought up to date': '갤러리 게시물을 지금 버전으로 바꿨습니다',
  'Too big for the gallery': '갤러리에 올리기에는 너무 큽니다',
  'Your account cannot post to the gallery': '이 계정은 갤러리에 올릴 수 없습니다',
  'Could not post to the gallery': '갤러리에 올리지 못했습니다',
  'Checking the gallery': '갤러리 확인 중',
  'In the gallery. Post it again to show this version': '갤러리에 올라가 있습니다. 다시 올리면 지금 버전으로 바뀝니다',
  'Everyone can see it in the gallery': '갤러리에서 누구나 볼 수 있게 됩니다',
  'Take it out': '내리기',
  'Post again': '다시 올리기',
  'Post': '올리기',
  'Taken out of the gallery': '갤러리에서 내렸습니다',
  'Could not take it out of the gallery': '갤러리에서 내리지 못했습니다',
  'Could not copy the link': '링크를 복사하지 못했습니다',
  'Take down': '내리기',
  'Take it out of the gallery?': '갤러리에서 내릴까요?',
  'Only approved accounts can post here': '승인된 계정만 올릴 수 있습니다',
  'The gallery could not be loaded': '갤러리를 불러오지 못했습니다',
  'Loading': '불러오는 중',
  'Nothing here yet': '아직 올라온 실험이 없습니다',
  'Could not change the rank': '랭크를 바꾸지 못했습니다',
  'No name': '이름 없음',
  'Find a name': '이름 찾기',
  'VERIFIED can post to the gallery and take down their own posts. ADMIN can also take down any post and give these ranks': 'VERIFIED는 갤러리에 올리고 자기 게시물을 내릴 수 있습니다. ADMIN은 다른 사람의 게시물도 내릴 수 있고, 이 랭크를 주거나 뺏을 수 있습니다',
  'The list could not be loaded': '목록을 불러오지 못했습니다',
  'This gallery post is not there any more': '이 갤러리 게시물은 더 이상 없습니다',
  'In the gallery, by {name}': '{name}의 갤러리 실험, 보기 전용',
  'Working it out': '계산 중',
  'Full screen': '전체 화면',
  'Leave full screen': '전체 화면 끝내기',
  'Turn off': '끄기',
  'Turn on': '켜기',
  'No reactions': '반응 없음',
  'New reaction': '새 반응',
  Delete: '삭제',
  'Reaction {n}': '반응 {n}',

  // main menu
  'New experiment': '새 실험',
  'Open file': '파일 열기',
  Folders: '폴더',
  'My experiments': '내 실험',
  'New folder': '새 폴더',
  'Folder {n}': '폴더 {n}',
  Examples: '예제',
  Rename: '이름 바꾸기',
  'Move to folder': '폴더로 옮기기',
  Duplicate: '복제',
  'No folder': '폴더 없음',
  'Delete for good?': '완전히 삭제할까요?',
  Keep: '그대로 두기',
  'Rename folder': '폴더 이름 바꾸기',
  'Remove folder': '폴더 지우기',
  'Remove folder? Its experiments stay': '폴더를 지울까요? 안의 실험은 남습니다',
  'Remove it': '지우기',
  '{n} scene': '장면 {n}개',
  '{n} scenes': '장면 {n}개',
  Untitled: '제목 없음',
  '{title} copy': '{title} 사본',
  Language: '언어',

  // notices
  'Saved to My experiments': '내 실험에 저장했습니다',
  'Could not save: storage full': '저장 공간이 가득 차서 저장하지 못했습니다',
  'Not an experiment file': '실험 파일이 아닙니다',
  'This experiment could not be read': '이 실험을 읽을 수 없습니다',

  // tutorial
  Tutorial: '튜토리얼',
  Weigh: '무게 달기',
  'Heat and stir': '가열과 교반',
  Pipette: '피펫',
  'Bake it black': '검게 굽기',
  Titrate: '적정',
  'Catch a gas': '기체 모으기',
  Distil: '증류',
  'Your reaction': '나만의 반응',
  'Silver from iron(II)': '철(II)로 은 석출',
  'Try it': '해 보기',
  'Build it': '만들기',
  "Put an electronic balance on the bench": "전자저울을 실험대에 놓기",
  "Put a 250 mL beaker on the balance": "250 mL 비커를 저울 위에 놓기",
  "Tare the balance": "저울 영점 맞추기",
  "Add 2.5 g copper(II) sulfate pentahydrate to the beaker": "비커에 황산 구리(II) 오수화물 2.5 g 넣기",
  "Add 50 mL water": "물 50 mL 넣기",
  "Put a hot plate on the bench": "가열 교반기를 실험대에 놓기",
  "Move the beaker onto the hot plate": "비커를 가열 교반기 위로 옮기기",
  "Put a thermometer in the beaker": "비커에 온도계 꽂기",
  "Set the plate's Heat to 70 °C": "가열 교반기 온도를 70 °C로 맞추기",
  "Switch Stir on": "교반 켜기",
  "Switch the plate's Heat off": "가열 교반기 가열 끄기",
  "Put a pH meter in the beaker": "비커에 pH 측정기 꽂기",
  "Put a 100 mL beaker on the bench": "100 mL 비커를 실험대에 놓기",
  "Add 40 mL 1 M sodium hydroxide to it": "거기에 1 M 수산화 나트륨 40 mL 넣기",
  "Put a 10 mL pipette on the bench": "10 mL 피펫을 실험대에 놓기",
  "Put a dropper on the bench": "스포이트를 실험대에 놓기",
  "Fill the pipette from the sodium hydroxide": "수산화 나트륨으로 피펫 채우기",
  "Empty it into the copper sulfate": "피펫을 황산 구리 용액에 비우기",
  "Fill the pipette again": "피펫 다시 채우기",
  "Empty it into the copper sulfate again": "황산 구리 용액에 다시 비우기",
  "Fill the dropper from the sodium hydroxide": "수산화 나트륨으로 스포이트 채우기",
  "Add 2 drops to the copper sulfate": "황산 구리 용액에 2방울 떨어뜨리기",
  "Set the plate's Heat to 200 °C": "가열 교반기 온도를 200 °C로 맞추기",
  "Switch the Heat off": "가열 끄기",
  "Put a paper filter funnel on the bench": "거름종이 깔때기를 실험대에 놓기",
  "Put a 250 mL Erlenmeyer flask under it": "그 아래에 250 mL 삼각 플라스크 놓기",
  "Pour 25 mL from the beaker into the funnel": "비커에서 깔때기로 25 mL 붓기",
  "Pour in the rest": "나머지 모두 붓기",
  "Put a second hot plate on the bench": "가열 교반기를 하나 더 실험대에 놓기",
  "Put an evaporating dish on it": "그 위에 증발 접시 놓기",
  "Pour 10 mL of the filtrate into the dish": "거른 액체 10 mL를 증발 접시에 붓기",
  "Set its Heat to 300 °C": "그 가열 온도를 300 °C로 맞추기",
  "Put a centrifuge on the bench": "원심분리기를 실험대에 놓기",
  "Put a 20 mL test tube in it": "20 mL 시험관을 거기에 꽂기",
  "Add 5 mL 0.1 M barium chloride": "0.1 M 염화 바륨 5 mL 넣기",
  "Add 5 mL 0.1 M sodium sulfate": "0.1 M 황산 나트륨 5 mL 넣기",
  "Set the Speed to 4000 rpm": "속도를 4000 rpm으로 맞추기",
  "Set the Speed to 0": "속도를 0으로 맞추기",
  "Put a 25 mL measuring cylinder on the bench": "25 mL 눈금실린더를 실험대에 놓기",
  "Put a 100 mL volumetric flask on the bench": "100 mL 부피 플라스크를 실험대에 놓기",
  "Add 20 mL 0.5 M copper(II) sulfate to the cylinder": "눈금실린더에 0.5 M 황산 구리(II) 20 mL 넣기",
  "Pour the cylinder into the flask": "눈금실린더를 부피 플라스크에 붓기",
  "Add 80 mL water to the flask": "부피 플라스크에 물 80 mL 넣기",
  "Put a spectrophotometer on the bench": "분광광도계를 실험대에 놓기",
  "Put a cuvette in it": "큐벳을 거기에 넣기",
  "Add 3 mL water to the cuvette": "큐벳에 물 3 mL 넣기",
  "Empty the cuvette": "큐벳 비우기",
  "Pour 3 mL from the volumetric flask into it": "부피 플라스크에서 큐벳에 3 mL 붓기",
  "Set the wavelength to 620 nm": "파장을 620 nm로 맞추기",
  "Put a turbidimeter on the bench": "탁도계를 실험대에 놓기",
  "Add 1.5 mL 0.1 M barium chloride to that cuvette": "그 큐벳에 0.1 M 염화 바륨 1.5 mL 넣기",
  "Add 1.5 mL 0.1 M sodium sulfate to it": "거기에 0.1 M 황산 나트륨 1.5 mL 넣기",
  "Put an analytical balance on the bench": "분석용 저울을 실험대에 놓기",
  "Put a 100 mL beaker on it": "그 위에 100 mL 비커 놓기",
  "Add 40 mL water": "물 40 mL 넣기",
  "Add 10 g sucrose": "설탕 10 g 넣기",
  "Put a polarimeter on the bench": "편광계를 실험대에 놓기",
  "Put a refractometer on the bench": "굴절계를 실험대에 놓기",
  "Pour 10 mL of the sugar water into the polarimeter": "설탕물 10 mL를 편광계에 붓기",
  "Pour 1 mL into the refractometer": "굴절계에 1 mL 붓기",
  "Put a calorimeter on the bench": "열량계를 실험대에 놓기",
  "Put a thermometer in it": "거기에 온도계 꽂기",
  "Add 25 mL 1 M sodium hydroxide": "1 M 수산화 나트륨 25 mL 넣기",
  "Add 25 mL 1 M hydrochloric acid": "1 M 염산 25 mL 넣기",
  "Add 50 mL water to it": "거기에 물 50 mL 넣기",
  "Put a conductivity meter in it": "거기에 전기 전도도 측정기 꽂기",
  "Add 0.5 g sodium chloride": "염화 나트륨 0.5 g 넣기",
  "Put a water bath on the bench": "항온 수조를 실험대에 놓기",
  "Put an ice bath on the bench": "얼음 수조를 실험대에 놓기",
  "Set the water bath to 60 °C": "항온 수조를 60 °C로 맞추기",
  "Put a 50 mL beaker in the water bath": "50 mL 비커를 항온 수조에 넣기",
  "Put a 50 mL beaker in the ice bath": "50 mL 비커를 얼음 수조에 넣기",
  "Add 30 mL water to each beaker": "비커마다 물 30 mL 넣기",
  "Put a thermometer in each beaker": "비커마다 온도계 꽂기",
  "Put a 50 mL burette on the bench": "50 mL 뷰렛을 실험대에 놓기",
  "Put a 250 mL Erlenmeyer flask under its tip": "뷰렛 끝 아래에 250 mL 삼각 플라스크 놓기",
  "Fill the burette with 50 mL 0.1 M hydrochloric acid": "뷰렛에 0.1 M 염산 50 mL 채우기",
  "Add 25 mL 0.1 M sodium hydroxide to the flask": "플라스크에 0.1 M 수산화 나트륨 25 mL 넣기",
  "Add 3 drops of phenolphthalein": "페놀프탈레인 3방울 넣기",
  "Set the burette Flow to 0.5 mL/s": "뷰렛 유량을 0.5 mL/s로 맞추기",
  "Close it: Flow 0": "유량을 0으로 잠그기",
  "Put a 250 mL Erlenmeyer flask on the bench": "250 mL 삼각 플라스크를 실험대에 놓기",
  "Put a 50 mL test tube beside it": "그 옆에 50 mL 시험관 놓기",
  "Add 30 mL limewater to the test tube": "시험관에 석회수 30 mL 넣기",
  "Connect a tube from the flask to the test tube": "플라스크에서 시험관으로 관 연결하기",
  "Add 0.2 g calcium carbonate to the flask": "플라스크에 탄산 칼슘 0.2 g 넣기",
  "Add 30 mL 1 M hydrochloric acid to it": "거기에 1 M 염산 30 mL 넣기",
  "Put a 100 mL Erlenmeyer flask on the bench": "100 mL 삼각 플라스크를 실험대에 놓기",
  "Put a 100 mL gas syringe on the bench": "100 mL 기체 주사기를 실험대에 놓기",
  "Connect a tube from that flask to the syringe": "그 플라스크에서 주사기로 관 연결하기",
  "Add 20 mL 1 M hydrochloric acid to it": "거기에 1 M 염산 20 mL 넣기",
  "Add 0.05 g magnesium": "마그네슘 0.05 g 넣기",
  "Put a heating mantle on the bench": "가열 맨틀을 실험대에 놓기",
  "Put a 250 mL round-bottom flask in it": "250 mL 둥근바닥 플라스크를 거기에 넣기",
  "Add 60 mL water": "물 60 mL 넣기",
  "Add 30 mL ethanol": "에탄올 30 mL 넣기",
  "Put a condenser on the bench": "냉각기를 실험대에 놓기",
  "Put a 100 mL Erlenmeyer flask under its outlet": "냉각기 출구 아래에 100 mL 삼각 플라스크 놓기",
  "Connect a tube from the round-bottom flask to the condenser": "둥근바닥 플라스크에서 냉각기로 관 연결하기",
  "Set the mantle's Heat to 250 °C": "가열 맨틀 온도를 250 °C로 맞추기",
  "Switch the mantle off": "가열 맨틀 끄기",
  "Put a 20 mL test tube on the bench": "20 mL 시험관을 실험대에 놓기",
  "Add 5 mL 0.1 M iron(II) sulfate": "0.1 M 황산 철(II) 5 mL 넣기",
  "Add 5 mL 0.1 M silver nitrate": "0.1 M 질산 은 5 mL 넣기",
  Fold: '접기',
  Show: '펼치기',
  'Arrange': '정리하기',
  'Filter': '거르기',
  'Evaporate': '증발',
  'Spin down': '원심분리',
  'Measure volume': '부피 재기',
  'Light': '빛으로 재기',
  'Sugar': '설탕물',
  'Heat of reaction': '반응열',
  'Baths': '수조',
  'Your substance': '나만의 물질',
  'Keep it': '저장과 공유',
  'Each step has a time: tap it to move there, then do the step. Apparatus goes on the bench and chemicals into vessels, from the Apparatus and Chemicals lists. Play to watch it run.':
    '단계마다 시각이 있습니다. 시각을 누르면 그때로 이동하니, 그 자리에서 단계를 하세요. 기구 목록에서 기구를 실험대에 놓고, 시약 목록에서 시약을 용기에 넣습니다. 재생하면 진행되는 모습을 볼 수 있습니다.',
  'Select an object for its buttons: rotate, duplicate, remove. In its panel, type a new name, and Name on bench shows it. Undo takes back any change.':
    '물체를 선택하면 회전, 복제, 삭제 버튼이 나옵니다. 속성 창에서 이름을 새로 적을 수 있고, 이름 표시를 켜면 실험대에 이름이 보입니다. 실행 취소로 어떤 변경이든 되돌릴 수 있습니다.',
  'Drop a vessel on the hot plate, then select the plate to set Heat and Stir. A thermometer dropped into the liquid shows its temperature.':
    '용기를 가열 교반기에 올린 뒤 가열 교반기를 선택해 가열과 교반을 정하세요. 온도계를 액체에 꽂으면 온도가 보입니다.',
  'Drag a pipette or dropper onto a vessel to fill it, then onto another to empty it. Sodium hydroxide turns the blue solution into a blue solid. Select the beaker to see its pH, ions and solids.':
    '홀피펫이나 스포이트를 용기에 끌어다 놓으면 채워지고, 다른 용기에 놓으면 비워집니다. 수산화 나트륨을 넣으면 파란 용액에서 파란 고체가 생깁니다. 비커를 선택하면 pH와 이온, 고체를 볼 수 있습니다.',
  "Strong heat turns copper(II) hydroxide into black copper(II) oxide. The Scene panel lists this scene's steps: tap one to jump to it. Zoom the timeline in for long scenes.":
    '세게 가열하면 수산화 구리(II)가 검은 산화 구리(II)로 바뀝니다. 장면 창에 이 장면의 단계가 있으니, 단계를 누르면 그 시점으로 갑니다. 긴 장면은 타임라인을 확대해 보세요.',
  'A vessel dropped on the top half of a funnel pours into it; one dropped on the lower half sits under it. The black solid stays on the paper. Pick Buchner in the apparatus list for the other funnel.':
    '용기를 깔때기 위쪽에 놓으면 깔때기에 붓고, 아래쪽에 놓으면 그 밑에 받칩니다. 검은 고체는 거름종이에 남습니다. 기구 목록에서 뷰흐너를 고르면 다른 깔때기를 쓸 수 있습니다.',
  'The clear filtrate is sodium sulfate in water. Boiled dry in an evaporating dish, the salt is left behind.':
    '맑게 걸러진 액체는 황산 나트륨 수용액입니다. 증발 접시에서 끓여 말리면 염이 남습니다.',
  'Barium sulfate is too fine to settle on its own. A test tube in the centrifuge, spun fast, packs it to the bottom.':
    '황산 바륨은 너무 고와서 저절로 가라앉지 않습니다. 시험관을 원심분리기에 넣고 빠르게 돌리면 바닥에 모입니다.',
  'A measuring cylinder is quick; a volumetric flask is exact at its mark. 20 mL of 0.5 M copper sulfate made up to 100 mL is 0.1 M, for the next scene.':
    '눈금실린더는 빠르고, 부피 플라스크는 표선에서 정확합니다. 0.5 M 황산 구리 20 mL를 100 mL로 묽히면 다음 장면에 쓸 0.1 M 용액이 됩니다.',
  'A cuvette goes in the spectrophotometer. Blank it with water, then read the sample: copper absorbs orange-red light, near 620 nm. The turbidimeter reads how cloudy a sample is.':
    '큐벳을 분광광도계에 넣고 물로 바탕 보정을 한 뒤 시료를 잽니다. 구리 이온은 620 nm 근처의 주황빛 빨간색을 흡수합니다. 탁도계는 시료가 얼마나 뿌연지 잽니다.',
  'The analytical balance weighs to 0.1 mg. Sugar water turns polarised light and bends light more than water: the polarimeter and refractometer each have their own cell to pour into.':
    '분석용 저울은 0.1 mg까지 잽니다. 설탕물은 편광을 회전시키고 물보다 빛을 더 많이 꺾습니다. 편광계와 굴절계에는 각자 셀이 있어 시료를 부어 넣습니다.',
  'The calorimeter keeps heat in: acid meets base and the thermometer climbs. The conductivity meter shows ions: salt dissolving in pure water sends it up.':
    '열량계는 열이 빠져나가지 않게 막습니다. 산과 염기가 만나면 온도가 올라갑니다. 전기 전도도 측정기는 이온을 보여 줍니다. 순수한 물에 소금이 녹으면 값이 올라갑니다.',
  'A water bath holds its set temperature, from 15 to 95 °C; an ice bath holds 0 °C. Both warm or cool what stands in them, gently.':
    '항온 수조는 15~95 °C 사이에서 정한 온도를, 얼음 수조는 0 °C를 유지합니다. 안에 놓인 용기를 천천히 데우거나 식힙니다.',
  'Base and phenolphthalein in the flask, acid in the burette. Select the burette and set Flow; the pink fades near 25 mL. A flask dropped on the lower half of the stand sits under the tip.':
    '삼각 플라스크에는 염기와 페놀프탈레인이, 뷰렛에는 산이 들어 있습니다. 뷰렛을 선택해 유량을 정하면 25 mL 근처에서 분홍색이 사라집니다. 플라스크를 스탠드 아래쪽에 놓으면 뷰렛 끝 바로 아래에 자리 잡습니다.',
  'Select a vessel, press Connect tube, then pick where the gas should go. Carbon dioxide from the marble turns the limewater milky; hydrogen from magnesium fills the gas syringe. Gases under Chemicals bubble in straight from a cylinder.':
    '용기를 선택하고 관 연결을 누른 뒤, 기체를 보낼 곳을 고르세요. 대리석에서 나온 이산화 탄소는 석회수를 뿌옇게 하고, 마그네슘에서 나온 수소는 기체 주사기를 채웁니다. 시약의 기체는 봄베에서 바로 불어 넣습니다.',
  'The heating mantle boils water and ethanol; the condenser cools the vapour into the flask below it. Run it at x60, then select the receiver and compare it with the boiling flask.':
    '가열 맨틀이 물과 에탄올을 끓이고, 냉각기가 증기를 식혀 아래 플라스크에 모읍니다. x60으로 진행한 뒤 받는 플라스크를 선택해 끓는 플라스크와 비교해 보세요.',
  'My substances, first in the Chemicals list, opens an editor: give a substance a formula, molar mass, whether it is a solid, liquid or gas, how well it dissolves and a colour. It then works like any other chemical.':
    '시약 목록 맨 위의 내 물질에서 편집 창을 엽니다. 화학식, 몰질량, 고체인지 액체인지 기체인지, 용해도, 색을 정하면 다른 시약처럼 쓸 수 있습니다.',
  'Reactions, at the top or in the menu, holds reactions you write. The silver here comes from one written there. An order or a ΔG° is optional: with ΔG° the reaction also runs back and stops at equilibrium.':
    '위쪽 버튼이나 메뉴의 반응에서 직접 쓴 반응을 다룹니다. 여기서 생기는 은은 거기 적힌 반응에서 나옵니다. 차수와 ΔG°는 넣지 않아도 됩니다. ΔG°를 넣으면 역반응도 일어나 평형에서 멈춥니다.',
  'A changed tutorial is saved under My experiments. A scene is one stretch of time; add one with + beside the tabs. Export keeps the experiment as a file. Signed in, Share link makes a link, and members with a rank post to the Gallery.':
    '바꾼 튜토리얼은 내 실험에 저장됩니다. 장면은 이어지는 한 구간이며, 장면 탭 옆의 +로 추가합니다. 내보내기로 실험을 파일로 보관하고, 로그인하면 링크로 공유할 수 있습니다. 등급이 있는 회원은 갤러리에 올릴 수 있습니다.',
  'Play the scene': '장면 재생하기',
  'Drag the timeline back': '타임라인을 뒤로 끌기',
  'Zoom the bench in or out': '실험대 확대하거나 축소하기',
  'Rotate a device, like the balance': '저울 같은 장치 회전하기',
  'Duplicate an object': '물체 복제하기',
  'Remove the copy': '복제한 물체 삭제하기',
  'Undo a change': '실행 취소하기',
  'Redo it': '다시 실행하기',
  'Rename an object': '물체 이름 바꾸기',
  'Show its name on the bench': '실험대에 이름 표시하기',
  'Change the playback speed': '재생 속도 바꾸기',
  'Pour one vessel into another: drag it onto the other': '용기를 다른 용기에 끌어다 붓기',
  'Jump to a step from the list': '단계 목록에서 한 단계로 이동하기',
  'Zoom the timeline in': '타임라인 확대하기',
  'Blank the spectrophotometer': '분광광도계 바탕 보정하기',
  'Remove a tube': '관 빼기',
  'Reset the gas syringe': '기체 주사기 초기화하기',
  'Bubble a gas from the Gases list into a vessel': '기체 목록의 기체를 용기에 불어 넣기',
  'Open My substances': '내 물질 열기',
  'Make a substance, or start from an example': '새 물질을 만들거나 예시에서 시작하기',
  'Add it to a vessel': '만든 물질을 용기에 넣기',
  'Open Reactions': '반응 창 열기',
  'Switch the reaction off: this tube stays clear': '반응을 끄고 시험관이 맑게 남는지 보기',
  'Give a reactant an order, or the reaction a ΔG°': '반응물 차수나 ΔG° 넣어 보기',
  'Add a scene': '장면 추가하기',
  'Delete a step you added': '직접 추가한 단계 지우기',
  'Export it as a file': '파일로 내보내기',
  // the example card, after the tutorial was worked on
  Continue: '이어서 하기',
  'Start over': '처음부터',
  // scenes and the timeline
  'Back to scenes': '장면으로',
  'Earlier scenes': '앞 장면',
  'Later scenes': '뒤 장면',
  '{n} step': '단계 {n}개',
  '{n} steps': '단계 {n}개',
  // the shelf
  'Find apparatus': '기구 찾기',
  'Find a chemical': '시약 찾기',
  'Nothing found': '찾는 것이 없습니다',
  'Tap a vessel to add it': '넣을 용기를 누르세요',
  'Click a vessel to add it': '넣을 용기를 누르세요',
  'Click the bench to place it': '놓을 곳을 실험대에서 누르세요',
  // a vessel's properties and amounts
  Glass: '유리',
  'To the brim {n}': '가득 {n}',
  'Pick apparatus': '기구 고르기',
};

if (typeof document !== 'undefined') document.documentElement.lang = lang;
