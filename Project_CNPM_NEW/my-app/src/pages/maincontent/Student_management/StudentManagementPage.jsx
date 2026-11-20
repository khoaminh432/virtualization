import TempStudent from "./component/Student";
import Style from "./../styleMain.module.css";
import React, { useEffect, useState, useMemo } from "react";
import "./style.css";
import "./../searchbar.css";
import studentAPI from "../../../api/studentAPI";
import DetailStudent from "./component/formdetails/Detail_Student";
import AddStudent from "./component/addStudent";

function renderStudentsTable(students, onDetails) {
  return(students.length > 0 ? (
          students.map((student) => (
            <TempStudent 
              key={student.student_id}
              Tempstudent={student}
              onDetails={onDetails}
            />
          ))
        ) : (
          <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px', color: '#6b7280' }}>
            <p>Không tìm thấy học sinh phù hợp</p>
          </div>
        ));
}
function StudentManagementPage() {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showaddstudent, setShowAddStudent] = useState(false);
  const [filter, setFilter] = useState('all'); // filter by route
  const [searchQuery, setSearchQuery] = useState(''); // search by name
  const [pagestudent, setPageStudent] = useState({key: "default", value: null}); // page state: default, detail
  useEffect(() => {
    let active = true;
    studentAPI.getAllStudents()
      .then((response) => {
        if (response.data?.success === false || !Array.isArray(response.data?.data)) {
          throw new Error("Dữ liệu học sinh không hợp lệ");
        }
        if (active) setStudents(response.data.data);
      })
      .catch((err) => {
        console.error("Không thể tải danh sách học sinh:", err);
        if (active) setError("Không thể tải danh sách học sinh. Vui lòng thử lại sau.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const refreshStudents = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await studentAPI.getAllStudents();
      if (response.data?.success === false || !Array.isArray(response.data?.data)) {
        throw new Error('Dữ liệu học sinh không hợp lệ');
      }
      setStudents(response.data.data);
    } catch (err) {
      console.error('Không thể tải lại danh sách học sinh:', err);
      setError('Đã lưu thay đổi nhưng không thể tải lại danh sách học sinh. Vui lòng tải lại trang.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveStudent = async (data, studentId) => {
    const response = studentId != null
      ? await studentAPI.updateStudent(studentId, data)
      : await studentAPI.createStudent(data);
    if (response.data?.success !== true) {
      throw new Error('API không xác nhận lưu học sinh');
    }
    setShowAddStudent(false);
    setPageStudent({key: 'default', value: null});
    setFilter('all');
    setSearchQuery('');
    await refreshStudents();
  };

  const handleDeleteStudent = async (id) => {
    const response = await studentAPI.deleteStudent(id);
    if (response.data?.success !== true) {
      throw new Error('API không xác nhận xóa học sinh');
    }
    setPageStudent({key: 'default', value: null});
    setFilter('all');
    await refreshStudents();
  };

  const routes = useMemo(() => {
    const byId = new Map();
    students.forEach((student) => {
      if (student.route_id != null) {
        byId.set(String(student.route_id), student.route_name || String(student.route_id));
      }
    });
    return Array.from(byId, ([id, name]) => ({ id, name }));
  }, [students]);

  // filter + search logic
  const filteredStudents = useMemo(() => {
    let result = students;

    // filter by route
    if (filter !== 'all') {
      result = result.filter(s => s.route_id != null && String(s.route_id) === filter);
    }

    // search by name or id
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter(s => 
        (s.name || '').toLowerCase().includes(q) ||
        String(s.student_id ?? '').toLowerCase().includes(q)
      );
    }

    return result;
  }, [students, filter, searchQuery]);
  function showDefaultPage(){

    return (
      <>
      <header style={{width:"100%"}}>
        <div className={Style.row_direction} style={{justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h1 className={Style.setTitle_h1}><i className="fas fa-users" /> Quản Lý Học Sinh</h1>
            <p className="description">Quản lý và theo dõi danh sách học sinh đi xe buýt</p>
          </div>
          <div>
            <button style={{ color: "white" }} disabled={loading} onClick={()=>handleAddStudent(true)}>➕ Thêm Học Sinh</button>
          </div>
        </div>
      </header>

      {/* Dashboard cards */}
      

      {/* Search + Filter */}
      <div className={"row-container-searchbar " + Style.row_direction}>
        <div className="search-container">
          <i className="fas fa-search" />
          <input 
            style={{ fontSize: "1.1em" }} 
            type="text" 
            className="search-box" 
            placeholder="Tìm kiếm học sinh (tên hoặc mã)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="filter-container">
          <i className="fas fa-filter" />
          <select
            className="filter-select"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">Tất cả tuyến xe</option>
            {routes.map(route => <option key={route.id} value={route.id}>{route.name}</option>)}
          </select>
        </div>
      </div>

      {/* Card Grid - renders filtered students dynamically */}
      <div className="card-grid" style={{ display: pagestudent.key === 'detail' ? 'flex' : 'grid' }}>
        {loading ? <p role="status">Đang tải danh sách học sinh...</p> :
          error ? <p role="alert">{error}</p> : handleSwitchPage()}
      </div>
      </>
    )
  }
  function handleSwitchPage(){
    switch(pagestudent.key){
      case "detail":
        return <DetailStudent tempStudent={pagestudent.value} backToList={goBackToList}
          onSave={(data) => handleSaveStudent(data, pagestudent.value.student_id)}
          onDelete={handleDeleteStudent}/>;
      default:
        return renderStudentsTable(filteredStudents, handleStudentDetails);
    }
  }
  // helper functions

  const handleAddStudent = (bool) => {
    setShowAddStudent(bool);
  };
  

  const handleStudentDetails = (student) => {
    setPageStudent({key: "detail", value: student});
  };
  const goBackToList = () => {
    setPageStudent({key: "default", value: null});
  }
  return (
    <div className={Style.content_main_center + " " + Style.column_direction}>
      {/* Header */}
      {!showaddstudent && showDefaultPage()}
      {showaddstudent && <>
      <AddStudent onSave={(data) => handleSaveStudent(data)} onClose={() => handleAddStudent(false)}/>
      </>}
    </div>
  );
}

export default StudentManagementPage;