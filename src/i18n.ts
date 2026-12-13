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
  Phases: '상',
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
  'Drag apparatus and chemicals from the left onto the bench. Here a beaker goes on the balance, Tare zeroes it, and copper sulfate is weighed in. Drag the timeline to replay every step.':
    '왼쪽에서 기구와 시약을 실험대로 끌어오세요. 여기서는 비커를 전자저울에 올리고, 영점을 맞춘 뒤 황산 구리를 달아 넣습니다. 타임라인을 끌면 모든 단계를 다시 볼 수 있습니다.',
  'Drop a vessel on the hot plate, then select the plate to set Heat and Stir. A thermometer dropped into the liquid shows its temperature. Press play, or pick x10 to go faster.':
    '용기를 가열 교반기에 올린 뒤, 가열 교반기를 선택해 가열 온도와 교반을 정하세요. 온도계를 액체에 꽂으면 온도가 표시됩니다. 재생을 누르거나 x10을 고르면 빠르게 진행됩니다.',
  'Drag a pipette onto a vessel to fill it, then onto another to empty it. Sodium hydroxide turns the blue solution into a blue solid. Select the beaker to see its pH, ions and solids.':
    '홀피펫을 용기에 끌어다 놓으면 용액을 채우고, 다른 용기에 놓으면 내보냅니다. 수산화 나트륨을 넣으면 파란 용액에서 파란 고체가 생깁니다. 비커를 선택하면 pH와 이온, 고체를 볼 수 있습니다.',
  'A new scene starts where the last one ended. Strong heat turns copper(II) hydroxide into black copper(II) oxide. The + beside the scene tabs adds the next scene.':
    '새 장면은 앞 장면이 끝난 상태에서 시작합니다. 세게 가열하면 수산화 구리(II)가 검은 산화 구리(II)로 바뀝니다. 장면 탭 옆의 +로 다음 장면을 추가합니다.',
  'Base and phenolphthalein in the flask, acid in the burette. Select the burette and set Flow; the pink fades near 25 mL. A flask dropped on the lower half of the stand sits under the tip.':
    '삼각 플라스크에는 염기와 페놀프탈레인이, 뷰렛에는 산이 들어 있습니다. 뷰렛을 선택해 유량을 정하면 25 mL 근처에서 분홍색이 사라집니다. 플라스크를 스탠드 아래쪽에 놓으면 뷰렛 끝 바로 아래에 자리 잡습니다.',
  'Select a vessel, press Connect tube, then click the vessel the gas should go to. Carbon dioxide from the marble turns the limewater milky.':
    '용기를 선택하고 관 연결을 누른 뒤, 기체를 보낼 용기를 누르세요. 대리석에서 나온 이산화 탄소가 석회수를 뿌옇게 만듭니다.',
  'The heating mantle boils water and ethanol; the condenser cools the vapour into the flask below it. Run it at x60, then select the receiver and compare it with the boiling flask.':
    '가열 맨틀이 물과 에탄올을 끓이고, 냉각기가 증기를 식혀 아래 플라스크에 모읍니다. x60으로 진행한 뒤 받는 플라스크를 선택해 끓는 플라스크와 비교해 보세요.',
  'The flask button at the top opens Reactions, where you can write your own. The silver here comes from one written there: switch it off and this tube stays clear. Open and Export keep experiments as files.':
    '위쪽의 플라스크 버튼을 누르면 반응 창이 열리고, 반응을 직접 쓸 수 있습니다. 여기서 생기는 은은 그 창에 적힌 반응에서 나옵니다. 그 반응을 끄면 시험관이 맑게 남습니다. JSON 열기와 내보내기로 실험을 파일로 보관할 수 있습니다.',
};

if (typeof document !== 'undefined') document.documentElement.lang = lang;
