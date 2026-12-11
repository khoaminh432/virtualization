import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Tracking from './Tracking';
import routeAPI from './api/routeAPI';
import axiosClient from './api/AxiosClient';
import { createRoute, searchAddress } from './api/OpenStreetMap';

jest.mock('./api/routeAPI', () => ({ getAll: jest.fn(), getRouteStops: jest.fn() }));
jest.mock('./api/AxiosClient', () => ({ get: jest.fn() }));
jest.mock('./api/OpenStreetMap', () => ({ createRoute: jest.fn(), searchAddress: jest.fn() }));
jest.mock('./components/MapTracking/TrackingMap', () => ({ points, path, buses }) => (
  <div data-testid="map">{points.map(p => p.label).join('|')} / {path.length} / {buses.map(b => b.bus_id).join(',')}</div>
));

beforeEach(() => {
  jest.resetAllMocks();
  routeAPI.getAll.mockResolvedValue({ data: [
    { route_id: 'R1', route_name: 'Tuyến một' },
    { route_id: 'R2', route_name: 'Tuyến hai' },
  ] });
  routeAPI.getRouteStops.mockImplementation(id => Promise.resolve({ data: id === 'R1' ? [
    { stop_id: 'S1', stop_name: 'Trạm A', latitude: '10.1', longitude: '106.1' },
    { stop_id: 'S2', stop_name: 'Trạm B', latitude: '10.2', longitude: '106.2' },
  ] : [{ stop_id: 'S3', stop_name: 'Trạm C', latitude: '10.3', longitude: '106.3' }] }));
  axiosClient.get.mockImplementation((url, config) => Promise.resolve({ data: config.params.route_id === 'R1' ? [
    { bus_id: 'B1', license_plate: '59A', default_route_id: 'R1', latitude: '10.1', longitude: '106.1', location_time: '2025-01-01T00:00:00Z' },
    { bus_id: 'B2', default_route_id: 'R1', latitude: null, longitude: null },
  ] : [] }));
  createRoute.mockResolvedValue({ success: true, coordinates: [[10.1, 106.1], [10.2, 106.2]], distance: 1000, duration: 600,
    steps: [{ maneuver: { type: 'turn', modifier: 'left' }, name: 'Đường A', distance: 200 }] });
});

test('shows real bus positions, ordered stops and driving directions', async () => {
  render(<Tracking />);
  expect(await screen.findByText('Trạm A')).toBeInTheDocument();
  expect(await screen.findByText(/rẽ trái vào Đường A/)).toBeInTheDocument();
  expect(screen.getByText(/Quãng đường: 1.00 km/)).toBeInTheDocument();
  expect(screen.getByText(/Chưa có tọa độ/)).toBeInTheDocument();
  expect(screen.getByText(/không phải mô phỏng/)).toBeInTheDocument();
  expect(screen.getByTestId('map')).toHaveTextContent('Trạm 1: Trạm A|Trạm 2: Trạm B / 2 / B1,B2');
  fireEvent.change(screen.getByLabelText('Xe theo tuyến'), { target: { value: 'B1' } });
  expect(screen.getByTestId('map')).toHaveTextContent('/ B1');
  expect(screen.queryByText(/Chưa có tọa độ/)).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Tìm mã xe hoặc biển số'), { target: { value: '59a' } });
  expect(screen.getByTestId('map')).toHaveTextContent('/ B1');
  expect(createRoute).toHaveBeenCalledWith(expect.objectContaining({ includeSteps: true }));
});

test('switches routes and removes the previous path and bus', async () => {
  render(<Tracking />);
  await screen.findByText(/rẽ trái vào Đường A/);
  fireEvent.change(screen.getByLabelText('Chọn tuyến'), { target: { value: 'R2' } });
  await screen.findByText('Trạm C');
  expect(screen.queryByText(/rẽ trái vào Đường A/)).not.toBeInTheDocument();
  expect(screen.getByTestId('map')).toHaveTextContent('Trạm 1: Trạm C / 0 /');
  expect(screen.getByText(/Cần ít nhất hai điểm/)).toBeInTheDocument();
});

test('reports routing failures without presenting straight lines as directions', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  createRoute.mockRejectedValue(new Error('offline'));
  render(<Tracking />);
  expect(await screen.findByText(/bản đồ chỉ nối thẳng/)).toBeInTheDocument();
  expect(screen.queryByText('Chỉ đường')).not.toBeInTheDocument();
  log.mockRestore();
});

test('reports missing stop coordinates without placing a fake marker', async () => {
  routeAPI.getRouteStops.mockResolvedValue({ data: [
    { stop_id: 'M1', stop_name: 'Thiếu tọa độ', latitude: null, longitude: null, address: 'Địa chỉ không có kết quả' },
  ] });
  searchAddress.mockResolvedValue([]);
  render(<Tracking />);
  await screen.findByText('Thiếu tọa độ');
  await waitFor(() => expect(screen.getByText(/Chưa xác nhận tọa độ/)).toBeInTheDocument());
  expect(screen.getByTestId('map')).toHaveTextContent('/ 0 /');
});

test('automatically uses geocoded route points and allows choosing another suggestion', async () => {
  routeAPI.getRouteStops.mockResolvedValue({ data: [
    { stop_id: 'P1', stop_name: 'Có tọa độ', latitude: 10.1, longitude: 106.1 },
    { stop_id: 'P2', stop_name: 'Cần xác nhận', address: 'Địa chỉ cần xác nhận' },
  ] });
  searchAddress.mockResolvedValue([
    { lat: '10.2', lon: '106.2', display_name: 'Gợi ý gần nhất' },
    { lat: '10.3', lon: '106.3', display_name: 'Gợi ý thay thế' },
  ]);
  render(<Tracking />);
  await waitFor(() => expect(createRoute).toHaveBeenCalledWith(expect.objectContaining({
    destination: expect.objectContaining({ lat: 10.2, lng: 106.2 }),
  })), { timeout: 3000 });
  const locationSelect = await screen.findByLabelText('Trạm 2: Cần xác nhận: vị trí gợi ý');
  fireEvent.change(locationSelect, { target: { value: '1' } });
  await waitFor(() => expect(createRoute).toHaveBeenLastCalledWith(expect.objectContaining({
    destination: expect.objectContaining({ lat: 10.3, lng: 106.3 }),
  })));
});

test('does not display stale stops when changing routes during loading', async () => {
  let resolveFirst;
  routeAPI.getRouteStops.mockImplementation(id => id === 'R1'
    ? new Promise(resolve => { resolveFirst = resolve; })
    : Promise.resolve({ data: [{ stop_id: 'S3', stop_name: 'Trạm C', latitude: 10.3, longitude: 106.3 }] }));
  render(<Tracking />);
  await waitFor(() => expect(resolveFirst).toBeDefined());
  fireEvent.change(screen.getByLabelText('Chọn tuyến'), { target: { value: 'R2' } });
  await screen.findByText('Trạm C');
  resolveFirst({ data: [{ stop_id: 'S1', stop_name: 'Trạm cũ', latitude: 10.1, longitude: 106.1 }] });
  await waitFor(() => expect(screen.queryByText('Trạm cũ')).not.toBeInTheDocument());
});
