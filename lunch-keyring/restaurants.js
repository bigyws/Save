// 체험 모드용 예시 식당 — config.js 에 카카오 키가 없을 때만 쓰여요.
// 키를 넣으면 고른 동네 근처 식당을 카카오 지도에서 자동으로 찾아요.
// walk: 걸어서 몇 분 (예시 거리 계산용)
window.RESTAURANTS = [
  { name: "예시 순대국",   area: "초이동", type: "국밥", menu: "순대국 특",     price: 11000, walk: 8,  tip: "다대기 따로 달라고 하세요" },
  { name: "예시 칼국수",   area: "초이동", type: "한식", menu: "바지락 칼국수", price: 9000,  walk: 5,  tip: "김치가 맛있어요" },
  { name: "예시 반점",     area: "초이동", type: "중식", menu: "짬뽕",          price: 9500,  walk: 6,  tip: "" },
  { name: "예시 김밥",     area: "초이동", type: "분식", menu: "참치김밥+라면", price: 8000,  walk: 3,  tip: "12시 전에 가면 바로 나와요" },
  { name: "예시 돈까스",   area: "미사",   type: "일식", menu: "등심 돈까스",   price: 10000, walk: 7,  tip: "" },
  { name: "예시 파스타",   area: "미사",   type: "양식", menu: "토마토 파스타", price: 14000, walk: 9,  tip: "점심 세트에 샐러드 포함" },
  { name: "예시 백반",     area: "미사",   type: "한식", menu: "제육 백반",     price: 9000,  walk: 4,  tip: "반찬 리필 돼요" },
  { name: "예시 마라탕",   area: "미사",   type: "중식", menu: "마라탕",        price: 11000, walk: 6,  tip: "맵기 1단계도 충분히 매워요" },
  { name: "예시 국밥",     area: "감일",   type: "국밥", menu: "돼지국밥",      price: 10000, walk: 10, tip: "" },
  { name: "예시 초밥",     area: "감일",   type: "일식", menu: "점심 초밥 세트", price: 15000, walk: 8, tip: "예약하면 기다리지 않아요" },
  { name: "예시 떡볶이",   area: "감일",   type: "분식", menu: "떡볶이+튀김",   price: 7500,  walk: 5,  tip: "" },
  { name: "예시 샌드위치", area: "감일",   type: "양식", menu: "BLT 샌드위치",  price: 8500,  walk: 4,  tip: "포장도 빨라요" },
  { name: "예시 냉면",     area: "천호",   type: "한식", menu: "물냉면",        price: 12000, walk: 7,  tip: "겨울엔 온면도 있어요" },
  { name: "예시 짜장",     area: "천호",   type: "중식", menu: "간짜장",        price: 8000,  walk: 5,  tip: "" },
  { name: "예시 우동",     area: "천호",   type: "일식", menu: "튀김 우동",     price: 9000,  walk: 6,  tip: "" },
  { name: "예시 설렁탕",   area: "천호",   type: "국밥", menu: "설렁탕",        price: 11000, walk: 9,  tip: "깍두기 국물 넣어 드세요" },
  { name: "예시 이자카야", area: "미사",   type: "술집", menu: "꼬치 모둠",     price: 18000, walk: 6,  tip: "저녁 6시 전엔 자리 넉넉해요" },
  { name: "예시 호프",     area: "천호",   type: "술집", menu: "치킨+생맥주",   price: 16000, walk: 5,  tip: "" }
];
