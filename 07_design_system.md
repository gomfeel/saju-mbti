
# Design System
사주 + MBTI 관계 분석 서비스

## 1. Design Principle

### Product Style
Content + Analytics Hybrid

콘텐츠형 서비스와 분석형 대시보드를 결합한 UI

### UX Goals
1. 관계를 직관적으로 이해
2. 분석 결과를 읽기 쉽게 제공
3. 네트워크 시각화를 서비스의 핵심 경험으로 사용

### Design Keywords
- Friendly
- Analytical
- Soft
- Clean

## 2. Color System

### Base Colors
- Primary: 차분한 블루 계열
- Background: 아주 밝은 회색 계열
- Card Background: 화이트
- Text Primary: 진한 회색
- Text Secondary: 중간 회색
- Border: 연한 회색

## 3. Relationship Color System

관계 네트워크에서 사용

| Level | Meaning | Color |
|---|---|---|
| 5 | 매우 좋은 궁합 | Blue |
| 4 | 좋은 궁합 | Green |
| 3 | 보통 | Gray |
| 2 | 갈등 가능 | Orange |
| 1 | 충돌 위험 | Red |

## 4. Typography System

### Font Style
추천
- Pretendard
- Inter

### Typography Scale
- Title Large: 페이지 타이틀
- Title Medium: 섹션 타이틀
- Body: 본문 텍스트
- Caption: 보조 설명

### Typography Usage
- 메인 점수: 큰 사이즈
- 한줄평: Medium
- 분석 텍스트: Body
- 설명: Caption

## 5. Layout System

### 전체 서비스 공통 구조

```text
Header
Tabs
Content
Bottom Action
````

### Header 구성

```text
Room Name
Participant Count
Share Button
New Room Button
Settings Icon
```

### Tabs

```text
메인
조합 궁합
모임 분석
참여자 분석
```

### Bottom Action

```text
나도 참여하기
```

## 6. Card System

이 서비스는 Card Based UI

### Card Types

1. Summary Card
2. Network Card
3. Analysis Card
4. Participant Card

### Card 스타일 규칙

* 둥근 모서리
* 부드러운 그림자
* 충분한 내부 여백
* 밝은 배경

## 7. Network Visualization System

### Node Design

* 형태: Circle
* 노드 내부: Zodiac Symbol
* 노드 아래: Name

### Node Interaction

노드 클릭 시

* Selected Node Highlight
* Connected Lines Highlight
* Other Nodes Dim

### Relationship Lines

* 형태: Curved Line
* 관계 느낌이 나도록 직선보다 곡선 우선

### Line Thickness

* Strong → Thick
* Weak → Thin

## 8. Button System

### Primary Button

주요 행동
예

* 모임 만들기
* 나도 참여하기

### Secondary Button

보조 행동
예

* 새 모임 만들기

### Ghost Button

텍스트 기반 행동
예

* 공유하기

## 9. Tab System

* 하단 라인 강조
* 활성 탭 텍스트 강조
* 탭 순서 고정

  * 메인
  * 조합 궁합
  * 모임 분석
  * 참여자 분석

## 10. Interaction System

### Node Interaction

* 노드 클릭 시 Highlight

### Score Animation

* Count Up Animation

### Loading Animation

* 관계 그래프 기반 느낌의 로딩 연출 가능

## 11. Icon System

* Simple Line Icons
* 사용 영역

  * Share
  * Settings
  * Add
  * Delete
  * Analysis

## 12. Spacing System

* Small: 컴포넌트 내부
* Medium: 카드 내부
* Large: 섹션 간격

## 13. Responsive Strategy

* 모바일 퍼스트
* 360~430px 폭 기준 최적화
* PC 전용 레이아웃 미제공

## 14. Design Tone Example

메인 화면 구성

```text
Score Card
Network Card
Best/Worst Card
Analysis Cards
```

## 15. 핵심 요약

* UI Style: Soft Dashboard
* Color: Bright Service Style
* Interaction: Network Visualization 중심
* Layout: Card Based

```
```
