import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {startTestServer} from './support/app-server.js';

let app;
before(async () => { app = await startTestServer(); });
after(async () => { await app.stop(); });

test('1. GET /api/rooms?date=... trả bookedSlots chỉ gồm lịch chưa hủy', async () => {
  await app.book({roomId: 1, date: '2099-08-01', startTime: '09:00', endTime: '10:00', title: 'Giữ chỗ'});
  await app.book({roomId: 1, date: '2099-08-01', startTime: '11:00', endTime: '12:00', title: 'Sẽ hủy'});
  const toCancel = (await app.listBookings()).find((b) => b.title === 'Sẽ hủy');
  await app.api(`/api/bookings/${toCancel.id}/cancel`, 'PATCH', {scope: 'single'});

  const roomsRes = await app.api('/api/rooms?date=2099-08-01', 'GET');
  assert.equal(roomsRes.status, 200);
  const room1 = roomsRes.body.find((r) => r.id === 1);
  assert.deepEqual(room1.bookedSlots, [{startTime: '09:00', endTime: '10:00'}]);
});

test('2. GET /api/bookings?owner=... lọc đúng lịch theo người đặt', async () => {
  await app.book({date: '2099-08-02', owner: 'Nam', title: 'Lịch của Nam'});
  await app.book({date: '2099-08-02', owner: 'Hà', startTime: '13:00', endTime: '14:00', title: 'Lịch của Hà'});

  const res = await app.api('/api/bookings?owner=Nam', 'GET');
  assert.equal(res.status, 200);
  assert.ok(res.body.some((b) => b.title === 'Lịch của Nam'));
  assert.ok(res.body.every((b) => b.owner === 'Nam'));
});

test('3. Đặt lặp với số tuần ngoài [2, 12] bị từ chối 400', async () => {
  const resLow = await app.book({date: '2099-08-10', repeatWeekly: true, weeks: 1});
  assert.equal(resLow.status, 400);
  const resHigh = await app.book({date: '2099-08-10', repeatWeekly: true, weeks: 13});
  assert.equal(resHigh.status, 400);
});

test('4. Đặt lặp với skipConflicts=true bỏ qua tuần trùng và chỉ tạo tuần trống', async () => {
  await app.book({date: '2099-09-08', title: 'Tuần bận'});
  const res = await app.book({
    date: '2099-09-01',
    title: 'Chuỗi bỏ qua trùng',
    repeatWeekly: true,
    weeks: 3,
    skipConflicts: true,
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.createdCount, 2);
  assert.deepEqual(res.body.dates, ['2099-09-01', '2099-09-15']);
});

test('5. Hủy với scope=following giữ buổi trước, chỉ hủy từ buổi được chọn trở đi', async () => {
  await app.book({date: '2099-10-01', title: 'Chuỗi 3 buổi', repeatWeekly: true, weeks: 3});
  const series = (await app.listBookings())
    .filter((b) => b.title === 'Chuỗi 3 buổi')
    .sort((a, b) => a.date.localeCompare(b.date));
  assert.equal(series.length, 3);

  const res = await app.api(`/api/bookings/${series[1].id}/cancel`, 'PATCH', {scope: 'following'});
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.cancelledIds, [series[1].id, series[2].id]);

  const updated = (await app.listBookings())
    .filter((b) => b.title === 'Chuỗi 3 buổi')
    .sort((a, b) => a.date.localeCompare(b.date));
  assert.equal(updated[0].status, 'booked');
  assert.equal(updated[1].status, 'cancelled');
  assert.equal(updated[2].status, 'cancelled');
});
