/* MY BASE 자료 목록
   이 파일만 고치면 사이트 내용이 바뀌어요.
   - public: true 로 두면 로그인 없이 공개 자료실(share.html)에도 나와요. */
window.SITE = {
  name: 'MY BASE',

  /* 자료실 파일. group: doc(문서) / media(사진·영상) / pack(압축) */
  files: [],

  /* 발표 (HTML 프레젠테이션). slides 폴더에 파일을 넣고 여기에 적어요.
     public 이 false 면 사이트 비밀번호로 잠겨요.
     사이트 발표 화면에서 공개하기·지우기를 눌러 바꾼 내용이 있으면 그게 먼저예요
     (드라이브 기록에 남고, 다음에 사이트를 올릴 때 build.mjs 가 따라요). */
  decks: [
    { id: 'd-flu', title: '독감의 원인을 다시 찾다', date: '12.01', slides: 10, public: false, url: 'slides/flu.html' },
    { id: 'd-apple', title: '사과 한 알', date: '11.19', slides: 10, public: false, url: 'slides/apple.html' }
  ],

  /* 캘린더 일정
     - date: 날짜(반복하면 시작 날짜) / allDay: 종일 / start·end: 시간
     - repeat.freq: none(안 함) / daily(매일) / weekly(매주) / monthly(매달) / yearly(매년)
     - repeat.interval: 몇 번마다 / repeat.byDay: 매주일 때 요일(0 = 일 … 6 = 토) / repeat.until: 이 날까지
     - color: blue / teal / amber / red / violet / pink
     - dday: true 면 D-day에도 나와요 / skip: 반복 중 빠진 날
     - alarm: 알림. 시간 있는 일정은 '0'(정시) '5' '10' '30' '60' '1440'(하루 전) 분 전, 종일 일정은 'd8'(당일 오전 8시) 'p20'(전날 오후 8시), 빈칸은 알림 없음 */
  events: [],

  /* 시간표: 교시별 시작·끝 시간, 요일별 과목 (1 = 월요일 … 5 = 금요일) */
  periods: [
    ['08:50', '09:35'], ['09:45', '10:30'], ['10:40', '11:25'], ['11:35', '12:20'],
    ['13:15', '14:00'], ['14:10', '14:55'], ['15:05', '15:50']
  ],
  timetable: {
    1: ['국어', '사회', '영어', '기술', '수학', '체육'],
    2: ['역사', '스포츠', '영어', '수학', '과학', '국어', '음악'],
    3: ['미술', '영어', '수학', '진로', '과학', '사회'],
    4: ['국어', '과학', '가정', '도덕', '미술', '체육', '역사'],
    5: ['기술', '국어', '영어', '과학', '체육', '동아리', '창체']
  },

  /* 자주 가는 사이트 (사이트 안에서 더하면 그 기기에 저장돼요) */
  links: []
};
