# Kết quả dọn máy chủ mà không đổi hành vi — S11 Bài 09

## 1. Các hành vi API mà bộ test cũ (`tests/booking-basics.test.js`) chưa canh

| STT | Đường API | Hành vi chưa được test cũ canh | Đã bổ sung ở `tests/bookings-behavior.test.js` |
|---|---|---|---|
| 1 | `GET /api/rooms?date=YYYY-MM-DD` | Trả `bookedSlots` theo ngày, chỉ gồm lịch `status = 'booked'` (không gồm lịch `'cancelled'`). | Test 1 |
| 2 | `GET /api/bookings?owner=...` | Lọc danh sách lịch theo đúng `owner` được truyền. | Test 2 |
| 3 | `POST /api/bookings` (`repeatWeekly: true`) | Từ chối `400` khi `weeks < 2` hoặc `weeks > 12`. | Test 3 |
| 4 | `POST /api/bookings` (`skipConflicts: true`) | Bỏ qua các tuần trùng và chỉ tạo các tuần còn trống (`createdCount`, `dates`). | Test 4 |
| 5 | `PATCH /api/bookings/:id/cancel` (`scope: 'following'`) | Giữ nguyên các buổi trước đó, chỉ hủy từ buổi được chọn trở đi (nếu chưa bắt đầu). | Test 5 |

## 2. Kiểm tra trước và sau khi tách `server/bookings.js`
- **Trước khi thêm test:** Nếu làm hỏng bộ lọc `?owner=` trong `GET /api/bookings`, bộ test cũ (`9/9`) vẫn xanh hoàn toàn vì chưa test `?owner=`.
- **Bổ sung test (`6dfe486`):** Viết `tests/bookings-behavior.test.js` gồm 5 test canh 5 hành vi trên và commit riêng trước khi tách code.
- **Tách `server/bookings.js` (`74af111`):** Tách `listBookings`, `createBooking`, `cancelBooking` (cùng `getCurrentLocalDateTime`, `isBookingNotStarted`) sang `server/bookings.js`; `server/index.js` chỉ còn định tuyến và static frontend.
  - `git diff --stat -- tests`: trống rỗng (không sửa bất kỳ tệp test nào).
  - Chạy lại toàn bộ test: **14/14 pass** (`9/9` cơ bản + `5/5` hành vi mới).
- **Kiểm chứng giao diện web:** Chạy `npm run build` và mở đủ 3 màn hình (`Đặt phòng`, `Phòng họp`, `Lịch của tôi`) tại `http://localhost:5191/` — mọi màn hiển thị và thao tác bình thường (`evidence/screen-booking.png`, `evidence/screen-rooms.png`, `evidence/screen-my-bookings.png`).
