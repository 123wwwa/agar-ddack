# 아가딱 (AgarDDack)

agar.io 방식의 실시간 멀티플레이 웹 게임입니다. Next.js 클라이언트와 Node.js 게임 서버가 한 저장소에 들어 있습니다.

**2020년 11월부터 2024년 12월까지 `agar.co.kr`에서 실제로 운영했던 게임**입니다. 전성기였던 2020~2022년에는 주간
사용자가 7,000명에 이르렀고(운영자의 기억), 기록이 남아 있는 2023년부터는 한 달에 최대 약 7,800명이
이용했습니다(Google Analytics). 지금은 운영을 마쳤고, 그 코드를 정리해 오픈소스로 공개합니다.

_A multiplayer browser game in the style of agar.io, with a Next.js client and a Node.js server. It ran at `agar.co.kr`
from November 2020 to December 2024. In its best days, 2020 to 2022, it had up to 7,000 users per week as its operator
remembers; Google Analytics, in use since 2023, shows up to about 7,800 per month. The user interface and this file are
in Korean; the code, its comments and the [protocol documentation](docs/PROTOCOL.md) are in English._

## 운영 당시 화면

![agar.co.kr에서 크리스마스 모드로 플레이하는 화면](docs/images/game-2022-12.webp)

_2022년 12월 24일, 소개 영상의 한 장면 (플레이: 쿠폰)_

| 메인 화면 (2022년 12월)                            | 메뉴와 일일 랭킹 (2023년 1월)                                |
| -------------------------------------------------- | ------------------------------------------------------------ |
| ![2022년 메인 화면](docs/images/menu-2022-12.webp) | ![2023년 메뉴와 일일 랭킹](docs/images/ranking-2023-01.webp) |

다른 이용자의 닉네임과 채팅은 가렸습니다. 지금 코드의 화면은 조금 다릅니다.

### 조회수와 사용자 수

Google Analytics로 집계한 2023년 1월~2024년 12월의 기록입니다. 전성기였던 그 전 기간은 집계가 남아 있지 않아서
그래프에 0으로 나옵니다.

| 항목             | 수                               |
| ---------------- | -------------------------------- |
| 총 조회수        | 약 29만 회                       |
| 총 방문(세션)    | 약 15만 회                       |
| 새 사용자        | 5만 7천 명 이상 (2024년 4월까지) |
| 최대 월간 사용자 | 약 7,800명 (2024년 7월)          |
| 최대 주간 사용자 | 약 2,700명 (2024년 7월)          |

![날짜별 조회수 그래프](docs/images/views-2022-2024.webp)

_날짜별 조회수_

![30일, 7일, 1일 동안의 사용자 수 그래프](docs/images/users-2022-2024.webp)

_사용자 수. 파란 선이 30일(월간), 초록 선이 7일(주간), 분홍 선이 1일이고, 오른쪽 숫자는 마지막 날의 값입니다._

## 기능

- 분열(2·4·8·16), 먹이 뱉기, 바이러스, 관전(자유 시점·플레이어 시점), 모바일 조이스틱
- 채팅, 귓속말, 차단, 신고, 지도 핑
- 스킨 선택과 업로드, 단축키와 화면 설정
- 구글 로그인, 계정 레벨, 전적, 일일·전체 랭킹 (선택 사항)
- FFA, 팀전, 토너먼트, 헝거게임, 좀비 등 게임 모드 9개와 봇

## 바로 실행하기

[Node.js](https://nodejs.org) 22.13 이상이 필요합니다. 데이터베이스나 Firebase 없이도 게스트로 게임을 할 수 있습니다.

```bash
npm install
npm run dev
```

브라우저에서 <http://localhost:3000>을 여세요. 서버는 3001번(HTTP API)과 4500번(게임) 포트를 씁니다.

혼자 해 보려면 [`server/config/gameserver1.ini`](server/config/gameserver1.ini)의 `serverBots`를 `20` 정도로 바꾸세요.

## 구조

| 폴더      | 내용                                                                      |
| --------- | ------------------------------------------------------------------------- |
| `client/` | Next.js 웹 클라이언트. 게임 화면은 `src/game`, 페이지는 `src/pages`       |
| `server/` | 게임 서버(`src/GameServer.js`), 게임 모드, HTTP API(`src/web`), DB 스키마 |
| `shared/` | 양쪽이 함께 쓰는 패킷 번호, 레벨 공식, 금칙어                             |
| `docs/`   | [통신 규약](docs/PROTOCOL.md)                                             |

## 명령어

| 명령어                                         | 하는 일                                                    |
| ---------------------------------------------- | ---------------------------------------------------------- |
| `npm run dev`                                  | 서버와 클라이언트를 개발 모드로 함께 실행                  |
| `npm run build`                                | 클라이언트 빌드                                            |
| `npm run start:server`, `npm run start:client` | 서버와 빌드된 클라이언트를 각각 실행                       |
| `npm test`                                     | 테스트. DB 테스트는 `TEST_DB_HOST` 등을 지정했을 때만 실행 |
| `npm run lint`, `npm run format`               | 코드 검사, 코드 정리                                       |
| `npm run bench -w server`                      | 틱 하나를 처리하는 데 걸리는 시간 측정                     |

`npm run start:server`로 실행하면 콘솔에서 `help`, `addbot 10`, `gamemode 1`, `playerlist` 같은 명령을 쓸 수 있습니다.

## 설정

- **게임 규칙:** `server/config/gameserver1.ini`. 게임 서버를 여러 개 띄우려면 `gameserver2.ini`를 만들고
  `masterserver.ini`의 `gameServers`를 늘리세요.
- **포트:** `server/config/masterserver.ini`
- **서버 환경:** [`server/.env.example`](server/.env.example)을 `server/.env`로 복사해서 채우세요.
- **클라이언트 환경:** [`client/.env.example`](client/.env.example)을 `client/.env.local`로 복사해서 채우세요.
  빌드할 때 들어가는 값이라 바꾸면 다시 빌드해야 합니다.

`.env` 파일은 커밋되지 않습니다. 비밀번호와 키를 코드나 ini 파일에 적지 마세요.

### 데이터베이스 (랭킹, 전적, 채팅 기록)

MariaDB 10.5 이상이 필요합니다. 없으면 점수와 기록을 저장하지 않습니다.

```bash
mariadb -e "CREATE DATABASE agar CHARACTER SET utf8mb4"
mariadb agar < server/db/schema.sql
```

이 데이터베이스에만 권한이 있는 계정을 만들고, `server/.env`의 `DB_*`에 적으세요. root 계정은 쓰지 마세요.

### 로그인 (Firebase)

1. Firebase 프로젝트를 만들고 Authentication에서 Google 로그인을 켭니다.
2. Firestore를 만들고 [`client/firestore.rules`](client/firestore.rules)의 규칙을 게시합니다. **이 규칙이 없으면
   사용자 정보가 보호되지 않습니다.**
3. 웹 앱 설정값을 `client/.env.local`에, 프로젝트 ID를 `server/.env`의 `FIREBASE_PROJECT_ID`에 적습니다.
4. 배포할 도메인을 Authentication의 승인된 도메인에 추가합니다.

서버는 구글의 공개 키로 토큰을 확인하므로 서비스 계정 키(Admin SDK 키)가 필요 없습니다.

### 스킨

모두가 쓰는 스킨은 `server/data/skins/<이름>.webp`에 넣습니다. 이름은 영문자와 숫자 1~5자입니다. 저장소에는 스킨
이미지가 들어 있지 않습니다. 사용자가 공개용으로 올린 스킨은 `server/data/skins-pending`에 쌓이며, 관리자가 확인하고
`skins` 폴더로 옮기며 이름을 바꿔야 게임에 나옵니다.

## 배포

클라이언트와 서버 앞에 리버스 프록시를 두고 HTTPS로 연결하는 방식을 권합니다. nginx 예시:

```nginx
# /etc/nginx/nginx.conf 의 http 블록 안
map $http_upgrade $connection_upgrade { default upgrade; '' close; }

server {
    server_name example.com; # 클라이언트
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
    }
}

server {
    server_name api.example.com; # HTTP API와 게임 서버
    client_max_body_size 1m;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    location / {
        proxy_pass http://127.0.0.1:3001;
    }
    location /game/1 {
        proxy_pass http://127.0.0.1:4500;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 1h;
    }
}
```

이 예시에 맞는 설정은 다음과 같습니다. 인증서(`listen 443 ssl` 등)는 따로 설정하세요.

| 파일                             | 값                                                                                      |
| -------------------------------- | --------------------------------------------------------------------------------------- |
| `client/.env.local`              | `NEXT_PUBLIC_API_URL=https://api.example.com`                                           |
| `server/.env`                    | `CORS_ORIGINS=https://example.com`, `TRUSTED_PROXIES=1`, `PUBLIC_ID_SECRET=<임의의 값>` |
| `server/config/masterserver.ini` | `publicGameUrl = wss://api.example.com/game/{id}`                                       |

`TRUSTED_PROXIES`는 서버 앞에 있는 프록시 수와 같아야 합니다. 값이 틀리면 접속 차단과 요청 제한이 엉뚱한 주소에
걸립니다. 3001번과 4500번 포트는 외부에서 직접 접속하지 못하게 막으세요.

## 개인정보

직접 운영한다면 아래 정보를 다루게 됩니다. 이용자에게 알리고, 필요한 기간만 보관하세요.

| 정보                                       | 쓰는 곳              | 저장 위치                                           |
| ------------------------------------------ | -------------------- | --------------------------------------------------- |
| IP 주소, 채팅 내용, 닉네임                 | 채팅 관리, 신고 처리 | MariaDB `chat`, `reports`, `suggestions`, `chatban` |
| 브라우저 식별자 (FingerprintJS)            | 게스트의 채팅 차단   | MariaDB `chat`, `suggestions`, `chatban`            |
| 구글 계정의 Firebase uid                   | 레벨, 전적, 스킨     | MariaDB, 스킨 폴더 이름                             |
| 사용자가 정한 이름과 소개, 설정, 차단 목록 | 프로필, 설정 동기화  | Firestore                                           |

- 구글 계정의 실명, 이메일, 사진은 데이터베이스와 Firestore에 저장하지 않습니다.
- 다른 이용자에게는 IP 주소 대신 되돌릴 수 없는 공개 ID를 보냅니다. 로그인한 이용자는 uid도 공개됩니다.
- 채팅 기록은 자동으로 지워지지 않습니다. `server/db/schema.sql`에 오래된 기록을 지우는 예시가 있습니다.

## 라이선스

코드는 [Apache License 2.0](LICENSE)으로 배포합니다. 게임 서버는 [Ogar](https://github.com/forairan/Ogar)와 그 포크인
[Cigar](https://github.com/m-byte/Cigar)에서 출발했습니다. 자세한 출처는 [NOTICE](NOTICE)에 있습니다.

agar.io 및 Miniclip과 관련이 없는 팬 프로젝트입니다.
