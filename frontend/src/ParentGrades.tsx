import { useEffect, useState } from 'react'
import { calculateWeightedAverage, getChildrenGrades, type ParentGrades as ChildGrades } from './grades'

function formatScore(score: number | string) {
  return Number(score).toLocaleString('vi-VN', { maximumFractionDigits: 2 })
}

export default function ParentGrades({ accessToken }: { accessToken: string }) {
  const [children, setChildren] = useState<ChildGrades[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedChildId, setSelectedChildId] = useState('all')
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true
    getChildrenGrades(accessToken)
      .then((items) => { if (active) setChildren(items) })
      .catch((caughtError: unknown) => {
        if (active) setError(caughtError instanceof Error ? caughtError.message : 'Không thể tải kết quả học tập')
      })
      .finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [accessToken, refreshKey])

  const visibleChildren = selectedChildId === 'all'
    ? children
    : children.filter(({ student }) => student.id === selectedChildId)

  return (
    <section className="enrollments-panel" aria-labelledby="parent-grades-title">
      <div className="enrollments-heading">
        <div><p className="eyebrow">GIA ĐÌNH</p><h2 id="parent-grades-title">Tiến độ học tập của con</h2></div>
        <span className="enrollment-count">{children.length}</span>
      </div>
      <p className="enrollments-message">Xem từng bài đánh giá, nhận xét và điểm trung bình của các hồ sơ học viên được liên kết với tài khoản phụ huynh.</p>
      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {error && <button className="secondary-button" type="button" onClick={() => {
        setError('')
        setIsLoading(true)
        setRefreshKey((key) => key + 1)
      }}>Tải lại kết quả</button>}
      {isLoading ? <p className="enrollments-message">Đang tải kết quả…</p> : children.length === 0 ? (
        <p className="enrollments-message">Tài khoản chưa được liên kết với hồ sơ học viên nào.</p>
      ) : (
        <>
          <label className="parent-child-filter">
            <span>Hồ sơ con cần xem</span>
            <select value={selectedChildId} onChange={(event) => setSelectedChildId(event.target.value)}>
              <option value="all">Tất cả học viên được liên kết</option>
              {children.map(({ student }) => <option key={student.id} value={student.id}>{student.fullName}</option>)}
            </select>
          </label>
          <ul className="parent-child-list">
            {visibleChildren.map(({ student }) => (
              <li className="parent-child-card" key={student.id}>
                <div className="enrollment-item-heading"><h3>{student.fullName}</h3><span className="enrollment-count">{student.enrollments.length} lớp</span></div>
                {student.enrollments.length === 0 ? <p className="enrollments-message">Chưa có lớp học được xác nhận.</p> : (
                  <ul className="enrollment-list parent-enrollment-list">
                    {student.enrollments.map(({ id, status, grade, assessmentResults, trainingClass }) => {
                      const average = calculateWeightedAverage(assessmentResults)
                      return (
                        <li className="enrollment-item" key={id}>
                          <div className="enrollment-item-heading">
                            <div><p className="enrollment-course-code">{trainingClass.course.code} · {trainingClass.code}</p><h4>{trainingClass.name}</h4></div>
                            <div className="action-center-heading-actions">
                              {status === 'TRANSFERRED' && <span className="status-badge status-transferred">Lớp đã chuyển</span>}
                              <span className="enrollment-count">{assessmentResults.length}/{trainingClass.assessments.length} bài</span>
                            </div>
                          </div>
                          <p className="enrollment-class">{trainingClass.course.name}</p>
                          {average && <p className="grade-progress-average">Trung bình có trọng số: {formatScore(average.score)} / 10</p>}
                          {grade && <p className="teacher-grade-current">Điểm tổng kết: {formatScore(grade.score)} / 10</p>}
                          {assessmentResults.length === 0 ? <p className="enrollments-message">Chưa có bài đánh giá nào được chấm.</p> : (
                            <ul className="grade-assessment-list">
                              {assessmentResults.map(({ id: resultId, score, feedback, assessment }) => (
                                <li key={resultId}>
                                  <div className="enrollment-item-heading"><h5>{assessment.title}</h5><span className="grade-score">{formatScore(score)} / {formatScore(assessment.maxScore)}</span></div>
                                  {assessment.description && <p className="enrollment-class">{assessment.description}</p>}
                                  <p className="grade-assessment-meta">Trọng số {formatScore(assessment.weight)}</p>
                                  {feedback && <p className="grade-feedback">{feedback}</p>}
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
