# Nhật ký giao việc

## 1. Lời giao đã dùng

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào và quyết gì |
|---|---|---|---|
| 1 | Liệt kê các hành vi của các đường API trong `server/index.js` mà `tests/booking-basics.test.js` chưa canh. | Agent chỉ ra 5 hành vi: `GET /api/rooms?date=`, `GET /api/bookings?owner=`, giới hạn `weeks` trong `[2, 12]`, `skipConflicts: true`, và `cancel` với `scope: 'following'`. | Đối chiếu với `server/index.js` và `tests/booking-basics.test.js`; thử bỏ lọc `?owner=` thấy 9/9 test cũ vẫn xanh, xác nhận thiếu test. |
| 2 | Viết `tests/bookings-behavior.test.js` phủ 5 hành vi đó trước khi tách code. | Agent tạo `tests/bookings-behavior.test.js` với 5 test kiểm tra đầy đủ mã HTTP, dữ liệu trả về và trạng thái DB. | Chạy cả 2 tệp test (9/9 + 5/5 pass), thử làm hỏng từng chỗ để thấy test mới báo đỏ rồi khôi phục, commit riêng tệp test (`6dfe486`). |
| 3 | Tách phần xử lý lịch đặt ra `server/bookings.js`, không sửa tệp test và không đổi hành vi. | Agent tạo `server/bookings.js` (`listBookings`, `createBooking`, `cancelBooking`) và rút gọn `server/index.js`. | Chạy lại 14/14 test đều pass, kiểm tra `git diff --stat -- tests` trống, commit (`74af111`). |

## 2. Kết quả test

| Mốc | Lệnh | Dòng tổng kết (tests, pass, fail) | Dòng lỗi chính | Commit |
|---|---|---|---|---|
| Trước khi làm | `node tests/booking-basics.test.js` | `tests 9, pass 9, fail 0` | Không có | `0217d1c` |
| Bổ sung test hành vi | `node tests/booking-basics.test.js` & `node tests/bookings-behavior.test.js` | `tests 14, pass 14, fail 0` | Không có | `6dfe486` |
| Sau khi tách `server/bookings.js` | `node tests/booking-basics.test.js` & `node tests/bookings-behavior.test.js` | `tests 14, pass 14, fail 0` | Không có | `74af111` |

## 3. Thử làm hỏng

| Làm hỏng chỗ nào | Test đỏ hay xanh | Mình làm gì tiếp |
|---|---|---|
| Bỏ lọc `WHERE b.owner = ?` trong `listBookings` | Test cũ vẫn xanh (`9/9`); test mới đỏ ngay tại test 2 (`Lịch của Hà` lọt vào kết quả) | Khôi phục `WHERE b.owner = ?`, test mới xanh lại (`5/5`) |
| Bỏ kiểm `weeks < 2 || weeks > 12` trong `createBooking` | Test mới đỏ tại test 3 (`weeks: 1` trả `409/201` thay vì `400`) | Khôi phục điều kiện `[2, 12]`, test mới xanh lại |
| Sửa `scope: 'following'` thành hủy cả buổi trước (`date >=` thành toàn bộ `series_id`) | Test mới đỏ tại test 5 (buổi 0 bị hủy thành `'cancelled'`) | Khôi phục `date >= ?`, toàn bộ `14/14` test xanh |

## 4. Một chỗ agent làm lệch hoặc làm thiếu

- Lệch gì: Không có chỗ lệch; `git diff --stat -- tests` sau khi tách trống rỗng và `npm run build` thành công.
- Phát hiện bằng cách nào: Chạy `git diff --stat -- tests`, chạy toàn bộ 14 test và mở kiểm tra 3 màn hình trên web.
- Đã xử lý và kiểm lại ra sao: Ghi nhận log test vào `evidence/test-before-refactor.txt`, `evidence/test-after-refactor.txt` và chụp ảnh 3 màn hình vào `evidence/`.

## 5. Giải thích bằng lời của mình

- **Test nào canh quy tắc, nó gửi gì và mong gì?**
  - Test 1–5 trong `tests/bookings-behavior.test.js` lần lượt gửi request `GET /api/rooms?date=...`, `GET /api/bookings?owner=Nam`, `POST /api/bookings` (`weeks: 1, 13` và `skipConflicts: true`), và `PATCH /api/bookings/:id/cancel` (`scope: 'following'`) để khóa chặt mã HTTP, dữ liệu JSON và trạng thái DB trước khi tách `server/bookings.js`.
- **Bộ test còn chưa canh điều gì?**
  - Chưa có test kiểm tra trường hợp `POST /api/bookings` gửi JSON lỗi cú pháp hoặc `PATCH /cancel` gửi body JSON không hợp lệ.
