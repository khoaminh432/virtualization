import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import StopManagementPage from './StopManagementPage';
import axiosClient from '../../../api/AxiosClient';

jest.mock('../../../api/AxiosClient', () => ({ get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() }));
jest.mock('../../../components/MapComponent', () => ({ onMapClick }) => (
  <button type="button" onClick={() => onMapClick({ lat: 10.5, lng: 106.6 })}>Chọn bản đồ</button>
));

beforeEach(() => {
  jest.resetAllMocks();
  axiosClient.get.mockResolvedValue({ data: { success: true, data: [
    { stop_id: 'S1', stop_name: 'Trạm A', address: 'Đường A', latitude: null, longitude: null, route_names: 'Tuyến 1, Tuyến 2' },
    { stop_id: 'S2', stop_name: 'Trạm B', address: 'Đường B', latitude: null, longitude: null, route_names: null },
    { stop_id: 'S3', stop_name: 'Trạm C', address: 'Đường C', latitude: 10.5, longitude: 106.6, route_names: null },
  ] } });
});

test('summarizes stops and filters by route assignment and search', async () => {
  render(<StopManagementPage />);
  await screen.findByText('Trạm A');

  const stats = within(screen.getByLabelText('Tổng quan trạm'));
  expect(stats.getByText('Tổng số trạm')).toBeInTheDocument();
  expect(stats.getByText('Đang phục vụ tuyến')).toBeInTheDocument();
  expect(stats.getByText('Đã có tọa độ')).toBeInTheDocument();
  expect(stats.getByText('3')).toBeInTheDocument();
  expect(screen.getByLabelText('Tìm trạm')).toBeInTheDocument();
  expect(screen.getByLabelText('Lọc theo tuyến')).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('Lọc theo tuyến'), { target: { value: 'unassigned' } });
  expect(screen.queryByText('Trạm A')).not.toBeInTheDocument();
  expect(screen.getByText('Trạm B')).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('Tìm trạm'), { target: { value: 'Đường A' } });
  expect(screen.getByText('Không tìm thấy trạm phù hợp')).toBeInTheDocument();
});

test('creates a stop with coordinates selected from the map', async () => {
  axiosClient.post.mockResolvedValue({ data: { success: true } });
  render(<StopManagementPage />);
  await screen.findByText(/Tuyến 1, Tuyến 2/);
  fireEvent.change(screen.getByLabelText('Tên điểm dừng'), { target: { value: 'Trạm mới' } });
  fireEvent.click(screen.getByRole('button', { name: 'Chọn bản đồ' }));
  expect(screen.getByLabelText('Vĩ độ')).toHaveValue(10.5);
  fireEvent.click(screen.getByRole('button', { name: 'Tạo trạm' }));
  await waitFor(() => expect(axiosClient.post).toHaveBeenCalledWith('/stops', {
    stop_name: 'Trạm mới', address: null, lat: 10.5, lng: 106.6,
  }));
  expect(await screen.findByText('Đã tạo trạm.')).toBeInTheDocument();
});

test('edits a stop and displays deletion conflicts', async () => {
  axiosClient.put.mockResolvedValue({ data: { success: true } });
  axiosClient.delete.mockRejectedValue({ response: { data: { message: 'Trạm đang được sử dụng' } } });
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  render(<StopManagementPage />);
  await screen.findByText(/Tuyến 1, Tuyến 2/);
  fireEvent.click(screen.getByRole('button', { name: 'Sửa Trạm A' }));
  fireEvent.change(screen.getByLabelText('Tên điểm dừng'), { target: { value: 'Tên mới' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
  await waitFor(() => expect(axiosClient.put).toHaveBeenCalledWith('/stops/S1', { stop_name: 'Tên mới', address: 'Đường A' }));
  await screen.findByText('Đã cập nhật trạm.');
  await screen.findByText(/Tuyến 1, Tuyến 2/);
  fireEvent.click(screen.getByRole('button', { name: 'Xóa Trạm A' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Trạm đang được sử dụng');
  confirm.mockRestore();
  log.mockRestore();
});
