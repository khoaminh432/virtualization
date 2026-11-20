import React from 'react';
import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import RouteManagementPage from './RouteManagementPage';
import routeAPI from '../../../api/routeAPI';

jest.mock('../../../api/routeAPI', () => ({
  getAll: jest.fn(), getStops: jest.fn(), getRouteStops: jest.fn(), addRouteStop: jest.fn(),
  create: jest.fn(), update: jest.fn(), remove: jest.fn(),
}));
jest.mock('../../../components/MapComponent', () => () => <div>Bản đồ</div>);
jest.mock('../../../components/MapHandle/SearchSuggestAddress', () => () => <div>Tìm trên bản đồ</div>);

const routes = [
  { route_id: 'TD1', route_name: 'Tuyến 1', start_point: 'Điểm A', end_point: 'Điểm B', planned_start: '06:00:00', planned_end: '07:00:00', student_count: 2, status: 'Đang hoạt động' },
  { route_id: 'TD2', route_name: 'Tuyến 2', student_count: 0, status: 'Bảo trì' },
];
beforeEach(() => {
  jest.resetAllMocks();
  routeAPI.getAll.mockResolvedValue({ data: routes });
  routeAPI.getRouteStops.mockResolvedValue({ data: [] });
  routeAPI.getStops.mockResolvedValue({ data: { success: true, data: [
    { stop_id: 'S1', stop_name: 'Trạm trống', route_id: null },
    { stop_id: 'S2', stop_name: 'Trạm đã dùng', route_id: 'TD1' },
  ] } });
});

test('creates a route with new stops in order and prevents losing an unfinished stop', async () => {
  routeAPI.create.mockResolvedValue({});
  render(<RouteManagementPage />);
  await screen.findByText('Tuyến 1');
  fireEvent.click(screen.getByRole('button', { name: /Thêm Tuyến xe/i }));
  await screen.findByLabelText('Trạm trống (S1)');
  fireEvent.change(screen.getByLabelText('Mã tuyến *'), { target: { value: 'TD3' } });
  fireEvent.change(screen.getByLabelText('Tên tuyến *'), { target: { value: 'Tuyến mới' } });
  fireEvent.change(screen.getByLabelText('Tên điểm dừng'), { target: { value: 'Trạm A' } });
  expect(screen.getByRole('button', { name: 'Lưu Tuyến xe' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Địa chỉ điểm dừng'), { target: { value: 'Đường A' } });
  fireEvent.click(screen.getByRole('button', { name: 'Thêm điểm dừng' }));
  await screen.findByText('Trạm A — Đường A');
  fireEvent.change(screen.getByLabelText('Tên điểm dừng'), { target: { value: 'Trạm B' } });
  fireEvent.change(screen.getByLabelText('Địa chỉ điểm dừng'), { target: { value: 'Đường B' } });
  fireEvent.click(screen.getByRole('button', { name: 'Thêm điểm dừng' }));
  await screen.findByText('Trạm B — Đường B');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Lưu Tuyến xe' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Lưu Tuyến xe' }));
  await waitFor(() => expect(routeAPI.create).toHaveBeenCalledWith(expect.objectContaining({
    new_stops: [{ stop_name: 'Trạm A', address: 'Đường A' }, { stop_name: 'Trạm B', address: 'Đường B' }],
  })));
});

test('adds a stop at a chosen position to an existing route and reloads the list', async () => {
  const first = [{ stop_id: 'A', stop_name: 'Trạm A', address: 'Đường A' }];
  routeAPI.getRouteStops.mockResolvedValueOnce({ data: first }).mockResolvedValueOnce({ data: [
    { stop_id: 'B', stop_name: 'Trạm B', address: 'Đường B' }, ...first,
  ] });
  routeAPI.addRouteStop.mockResolvedValue({});
  render(<RouteManagementPage />);
  fireEvent.click(within((await screen.findByText('Tuyến 1')).closest('tr')).getByRole('button', { name: 'Xem chi tiết' }));
  await screen.findByText('Trạm A — Đường A');
  fireEvent.change(screen.getByLabelText('Tên điểm dừng'), { target: { value: 'Trạm B' } });
  fireEvent.change(screen.getByLabelText('Địa chỉ điểm dừng'), { target: { value: 'Đường B' } });
  fireEvent.change(screen.getByLabelText('Vị trí trong tuyến'), { target: { value: '1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Thêm điểm dừng' }));
  await screen.findByText('Trạm B — Đường B');
  expect(routeAPI.addRouteStop).toHaveBeenCalledWith('TD1', {
    stop_name: 'Trạm B', address: 'Đường B', position: 1, expected_stop_ids: ['A'],
  });
});

test('preserves the stop draft while refreshing after a conflict', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  routeAPI.getRouteStops.mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({ data: [
    { stop_id: 'A', stop_name: 'Trạm A', address: 'Đường A' },
  ] });
  routeAPI.addRouteStop.mockRejectedValueOnce({ response: { data: { message: 'Danh sách điểm dừng đã thay đổi. Vui lòng tải lại.' } } });
  render(<RouteManagementPage />);
  fireEvent.click(within((await screen.findByText('Tuyến 1')).closest('tr')).getByRole('button', { name: 'Xem chi tiết' }));
  await screen.findByText('Chưa có điểm dừng.');
  fireEvent.change(screen.getByLabelText('Tên điểm dừng'), { target: { value: 'Trạm B' } });
  fireEvent.change(screen.getByLabelText('Địa chỉ điểm dừng'), { target: { value: 'Đường B' } });
  fireEvent.click(screen.getByRole('button', { name: 'Thêm điểm dừng' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Vui lòng tải lại');
  fireEvent.click(screen.getByRole('button', { name: 'Tải lại điểm dừng' }));
  await screen.findByText('Trạm A — Đường A');
  expect(screen.getByLabelText('Tên điểm dừng')).toHaveValue('Trạm B');
  expect(screen.getByLabelText('Địa chỉ điểm dừng')).toHaveValue('Đường B');
  log.mockRestore();
});

test('loads real routes, searches and filters using database statuses', async () => {
  render(<RouteManagementPage />);
  expect(await screen.findByText('Tuyến 1')).toBeInTheDocument();
  expect(screen.getByText('Tuyến 2')).toBeInTheDocument();
  fireEvent.change(screen.getByRole('combobox', { name: 'Trạng thái tuyến' }), { target: { value: 'Bảo trì' } });
  expect(screen.queryByText('Tuyến 1')).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole('combobox', { name: 'Trạng thái tuyến' }), { target: { value: 'all' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Tìm kiếm tuyến xe' }), { target: { value: 'điểm a' } });
  expect(screen.getByText('Tuyến 1')).toBeInTheDocument();
  expect(screen.queryByText('Tuyến 2')).not.toBeInTheDocument();
});

test('creates route with only unassigned stops and reloads the list', async () => {
  routeAPI.create.mockResolvedValue({ data: { message: 'Tạo tuyến thành công' } });
  routeAPI.getAll.mockResolvedValueOnce({ data: routes })
    .mockResolvedValueOnce({ data: [...routes, { route_id: 'TD3', route_name: 'Tuyến mới' }] });
  render(<RouteManagementPage />);
  await screen.findByText('Tuyến 1');
  fireEvent.click(screen.getByRole('button', { name: /Thêm Tuyến xe/i }));
  expect(await screen.findByLabelText('Trạm trống (S1)')).toBeInTheDocument();
  expect(screen.queryByText('Trạm đã dùng (S2)')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Mã tuyến *'), { target: { value: ' TD3 ' } });
  fireEvent.change(screen.getByLabelText('Tên tuyến *'), { target: { value: 'Tuyến mới' } });
  fireEvent.click(screen.getByLabelText('Trạm trống (S1)'));
  fireEvent.click(screen.getByRole('button', { name: 'Lưu Tuyến xe' }));
  expect(await screen.findByText('Tuyến mới')).toBeInTheDocument();
  expect(routeAPI.create).toHaveBeenCalledWith({
    route_id: 'TD3', route_name: 'Tuyến mới', start_point: null, end_point: null,
    stop_ids: ['S1'], planned_start: null, planned_end: null, status: 'Đang hoạt động',
  });
});

test('edits real route fields and retains form on API errors', async () => {
  routeAPI.update.mockRejectedValueOnce({ response: { data: { message: 'Không thể cập nhật' } } })
    .mockResolvedValueOnce({ data: { message: 'Đã lưu' } });
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  render(<RouteManagementPage />);
  const row = (await screen.findByText('Tuyến 1')).closest('tr');
  fireEvent.click(within(row).getByRole('button', { name: 'Xem chi tiết' }));
  fireEvent.click(screen.getByRole('button', { name: 'Sửa' }));
  fireEvent.change(screen.getByLabelText('Tên tuyến'), { target: { value: 'Tên mới' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Không thể cập nhật');
  expect(screen.getByLabelText('Tên tuyến')).toHaveValue('Tên mới');
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
  await screen.findByText('Tuyến 1');
  expect(routeAPI.update).toHaveBeenCalledWith('TD1', {
    route_name: 'Tên mới', start_point: 'Điểm A', end_point: 'Điểm B',
    planned_start: '06:00', planned_end: '07:00', status: 'Đang hoạt động',
  });
  log.mockRestore();
});

test('confirms delete and shows linked-record conflict', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  const confirm = jest.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  routeAPI.remove.mockRejectedValue({ response: { data: { message: 'Tuyến đang có điểm dừng' } } });
  render(<RouteManagementPage />);
  fireEvent.click(within((await screen.findByText('Tuyến 1')).closest('tr')).getByRole('button', { name: 'Xem chi tiết' }));
  fireEvent.click(screen.getByRole('button', { name: 'Xóa tuyến' }));
  expect(routeAPI.remove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Xóa tuyến' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Tuyến đang có điểm dừng');
  expect(routeAPI.remove).toHaveBeenCalledWith('TD1');
  confirm.mockRestore();
  log.mockRestore();
});

test('reports lookup errors and permits retry', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  routeAPI.getStops.mockRejectedValueOnce(new Error('Network error'));
  render(<RouteManagementPage />);
  await screen.findByText('Tuyến 1');
  fireEvent.click(screen.getByRole('button', { name: /Thêm Tuyến xe/i }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Không thể tải danh sách điểm dừng');
  expect(screen.getByRole('button', { name: 'Lưu Tuyến xe' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
  expect(await screen.findByLabelText('Trạm trống (S1)')).toBeInTheDocument();
  log.mockRestore();
});

test('refreshes available stops without losing selections that remain available', async () => {
  routeAPI.getStops.mockResolvedValueOnce({ data: { success: true, data: [
    { stop_id: 'S1', stop_name: 'Trạm 1', route_id: null },
    { stop_id: 'S2', stop_name: 'Trạm 2', route_id: null },
  ] } }).mockResolvedValueOnce({ data: { success: true, data: [
    { stop_id: 'S1', stop_name: 'Trạm 1', route_id: null },
    { stop_id: 'S2', stop_name: 'Trạm 2', route_id: 'TD1' },
  ] } });
  render(<RouteManagementPage />);
  await screen.findByText('Tuyến 1');
  fireEvent.click(screen.getByRole('button', { name: /Thêm Tuyến xe/i }));
  fireEvent.click(await screen.findByLabelText('Trạm 1 (S1)'));
  fireEvent.click(screen.getByLabelText('Trạm 2 (S2)'));
  fireEvent.click(screen.getByRole('button', { name: 'Tải lại điểm dừng' }));
  expect(await screen.findByLabelText('Trạm 1 (S1)')).toBeChecked();
  expect(screen.queryByLabelText('Trạm 2 (S2)')).not.toBeInTheDocument();
});
