import axiosClient from './AxiosClient';

const routeAPI = {
  getAll: () => axiosClient.get('/routes'),
  getStops: () => axiosClient.get('/students/options/stops'),
  getRouteStops: id => axiosClient.get(`/routes/${encodeURIComponent(id)}/stops`),
  addRouteStop: (id, data) => axiosClient.post(`/routes/${encodeURIComponent(id)}/stops`, data),
  create: data => axiosClient.post('/routes', data),
  update: (id, data) => axiosClient.put(`/routes/${encodeURIComponent(id)}`, data),
  remove: id => axiosClient.delete(`/routes/${encodeURIComponent(id)}`),
};

export default routeAPI;
