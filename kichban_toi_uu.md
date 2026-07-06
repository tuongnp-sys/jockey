# GDD: ĐUA BÒ BẢY NÚI — ĐẤU TRƯỜNG BÙN NƯỚC (H5)

> Bản thiết kế tối ưu từ `kichban_goc.md` — làm cơ sở triển khai code.

## 1. Triết lý thiết kế

| Cột | Cách đạt |
|-----|----------|
| Cuốn hút | Mỗi trận 45–75 giây, khoảnh khắc sát nút ở 15m cuối |
| Bắt mắt | Bùn văng, rung màn hình, slow-mo, khán giả phản ứng theo khoảng cách |
| Dễ chơi, khó thắng | 1 thao tác chính / giai đoạn; thắng = 70% kỹ năng + 30% quản lý tài nguyên |

## 2. Luồng game

```
Splash → Chọn vòng/trận → Pre-Race (3s) → Vòng Hô → Vòng Thả → Kết quả (+ sao)
```

**State machine:** `MENU → PRE_RACE → HO_ROUND → CHASE_ROUND → RESOLVE`

## 3. Core gameplay

### 3.1 Vòng Hô (Giữ làn)

- **Input:** Giữ & kéo theo Focus Ring (vòng tròn đồng tâm di chuyển).
- **Perfect:** trong ring | **Good:** ngoài ring < 40px | **Miss:** > 40px
- **Phạm luật:** 3 Miss liên tiếp HOẶC 5 Miss tổng → thua ngay
- **Nhuệ Khí:** Perfect +8, Good +3, Miss -5 (0–100)
- Nhuệ Khí ≥ 80 → buff +10% tốc độ 10m đầu Vòng Thả

### 3.2 Vòng Thả (Rượt đuổi)

- **Input:** Tap đúng nhịp trên thanh Xà-lót Timing
- **Vùng:** Miss 20% | Good 35% | Perfect 15% | Good 35% | Miss 20%
- **Perfect:** burst tốc ±0.8m | **Good:** ±0.4m | **Miss:** không tăng tốc
- **3 Perfect liên tiếp:** Combo "Sét Bùn" — burst lớn + zoom camera

**Vai trò:**
- **Chaser:** giẫm bừa đối thủ (distance ≤ 0) trước vạch đích
- **Evader:** qua đích với khoảng cách > 0.3m

### 3.3 Thanh Sức Bò (gộp Stamina + Rage)

- Perfect tiêu hao Sức Bò; Miss ít tiêu hao hơn
- Sức Bò < 20: cửa Perfect thu hẹp 30%, bò "thở dốc"
- Item **Nước Thốt Nốt:** hồi 40 Sức Bò, lái lệch +20% trong 5s

## 4. Kỹ năng (1/trận)

| ID | Tên | Hiệu ứng |
|----|-----|----------|
| `god_speed` | Thần Tốc | Auto-Perfect 3s, +50% tốc |
| `mud_shield` | Sóng Bùn | Evader: AI -25% tốc 2s; Chaser: lệch timing AI |
| `khmer_roar` | Hú Sóc Miên | AI miss 1 nhịp + lệch 1.5s |

## 5. Campaign

| Vòng | Tên | Trận | Trọng tâm |
|------|-----|------|-----------|
| 1 | Phum Sóc | 3 | Học luật, Chaser, AI hiền |
| 2 | Huyện Tri Tôn | 4 | Evader, Bùn Lún, Sóng Bùn |
| 3 | Tà Pạ | 4 | AI zic-zac, mưa giữa trận |
| 4 | Lửa Bảy Núi | 1 | Boss 3 act, slow-mo finale |

## 6. AI tiers

| Tier | Perfect rate | Ghi chú |
|------|--------------|---------|
| easy | 55% | Vòng 1 |
| medium | 65% | Vòng 2 |
| hard | 72% | Vòng 3 |
| boss | 78% | Vòng 4, +15% tốc 10m cuối |

## 7. Điều kiện sao

- ⭐ Hoàn thành trận (thắng)
- ⭐⭐ Perfect rate ≥ 50%, không phạm luật Vòng Hô
- ⭐⭐⭐ Perfect rate ≥ 60%, Nhuệ Khí ≥ 60, ≤ 2 Miss tổng Vòng Hô

## 8. Cấu trúc code

```
jockey/
  index.html
  data/campaign.json, constants.json, skills.json
  src/main.js, Game.js, HoRound.js, ChaseRound.js, AI.js, UI.js, config.js
  css/styles.css
```

## 9. Thứ tự MVP

1. ✅ MVP: Ho + Chase, Chaser, 1 AI tier
2. Evader, phạm luật, Nhuệ Khí
3. Skills + Sức Bò + 4 vòng campaign
4. ✅ Mưa, vũng bùn, boss slow-mo, leaderboard

## 11. v0.5 — Meta & Retention (đã triển khai)

- **Cửa hàng Nhuệ Khí** — mua bùa bằng 🔥 kiếm được khi thắng
- **4 loại bùa:** Tay Vững, Mắt Tinh, Chiến Ý, Bùa Thử Lại
- **Loadout** — chọn bùa trước mỗi trận
- **Bùa Thử Lại** — tiếp tục từ Vòng Thả khi thua (tối đa 3)
- **Tutorial** lần đầu chơi
- **Sprite bò** canvas nâng cấp (nài bò, bừa, sừng)

## 10. v0.4 — Đã triển khai

- Particle bùn + mưa (`Particles.js`)
- Âm thanh Web Audio: perfect/miss/combo/win (`Audio.js`)
- Khán giả + theme theo vòng (`RoundTheme.js`)
- AI zig-zag, boss Sóng Bùn che màn hình
- Finale slow-mo + 3 Perfect quyết định giẫm bừa
- Bảng xếp hạng local + chia sẻ kết quả
