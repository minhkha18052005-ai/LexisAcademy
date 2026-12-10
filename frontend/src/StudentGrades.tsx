import { useEffect, useState } from 'react'
import { LineChart, ProgressRing } from './components/ui/Charts'
import { calculateWeightedAverage, getMyGrades, type StudentGrade } from './grades'

function formatScore(score: number | string) {
  return Number(score).toLocaleString('vi-VN', { maximumFractionDigits: 2 })
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric',
  }).format(new Date(value))
}

export default function StudentGrades({ accessToken }: { accessToken: string }) {
  const [enrollments, setEnrollments] = useState<StudentGrade[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getMyGrades(accessToken)
      .then((items) => { if (active) setEnrollments(items) })
      .catch((caughtError: unknown) => {
        if (active) setError(caughtError instanceof Error ? caughtError.message : 'Không thể tải kết quả')
      })
      .finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [accessToken])

  return (
    <section className="enrollments-panel" aria-labelledby="student-grades-title">
      <div className="enrollments-heading">
        <div><p className="eyebrow">HỌC TẬP</p><h2 id="student-grades-title">Tiến độ và kết quả học tập</h2></div>
        <span className="enrollment-count">{enrollments.length}</span>
      </div>
      <p className="enrollments-message">Theo dõi các bài đánh giá, nhận xét và điểm trung bình có trọng số trong những lớp bạn đã xác nhận tham gia.</p>
      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {isLoading ? <p className="enrollments-message">Đang tải kết quả…</p> : enrollments.length === 0 ? (
        <p className="enrollments-message">Chưa có lớp học được xác nhận.</p>
      ) : (
        <ul className="enrollment-list">
          {enrollments.map(({ id, status, grade, assessmentResults, trainingClass }) => {
            const average = calculateWeightedAverage(assessmentResults)
            return (
              <li className="enrollment-item" key={id}>
                <div className="enrollment-item-heading">
                  <div><p className="enrollment-course-code">{trainingClass.course.code} · {trainingClass.code}</p><h3>{trainingClass.name}</h3></div>
                  <div className="action-center-heading-actions">
                    {status === 'TRANSFERRED' && <span className="status-badge status-transferred">Lớp đã chuyển</span>}
                    <span className="enrollment-count">{assessmentResults.length}/{trainingClass.assessments.length} bài</span>
                  </div>
                </div>
                <p className="enrollment-class">{trainingClass.course.name}</p>
                {(average || grade || assessmentResults.length >= 2) && (
                  <div className="v2-chart-panel-grid" style={{ margin: '10px 0 12px' }}>
                    {(average || grade) && (
                      <ProgressRing
                        percent={Math.round(((Number(grade?.score ?? average?.score ?? 0)) / 10) * 100)}
                        label={grade ? `Điểm tổng kết: ${formatScore(grade.score)} / 10` : `Trung bình: ${formatScore(average!.score)} / 10`}
                        sublabel={`${assessmentResults.length}/${trainingClass.assessments.length} bài đã chấm`}
                        tone={Number(grade?.score ?? average?.score ?? 0) >= 8 ? 'success' : Number(grade?.score ?? average?.score ?? 0) >= 5 ? 'primary' : 'warning'}
                      />
                    )}
                    {assessmentResults.length >= 2 && (
                      <div className="v2-chart-panel">
                        <div className="v2-chart-panel-head"><h3>Xu hướng điểm (% theo thang điểm từng bài)</h3></div>
                        <LineChart
                          unit="%"
                          minY={0}
                          maxY={100}
                          points={[...assessmentResults]
                            .sort((a, b) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime())
                            .map((r) => {
                              const maxS = Math.max(Number(r.assessment.maxScore) || 10, 1)
                              const pct = Math.round((Number(r.score) / maxS) * 100)
                              return {
                                id: r.id,
                                label: r.assessment.title,
                                value: pct,
                                displayValue: `${formatScore(r.score)} / ${formatScore(r.assessment.maxScore)} (${pct}%)`,
                                sublabel: formatDate(r.updatedAt),
                              }
                            })}
                        />
                      </div>
                    )}
                  </div>
                )}
                {average && <p className="grade-progress-average">Trung bình có trọng số: {formatScore(average.score)} / 10</p>}
                {grade && <p className="teacher-grade-current">Điểm tổng kết: {formatScore(grade.score)} / 10</p>}
                {assessmentResults.length === 0 ? <p className="enrollments-message">Chưa có bài đánh giá nào được chấm.</p> : (
                  <ul className="grade-assessment-list">
                    {assessmentResults.map(({ id: resultId, score, feedback, updatedAt, assessment }) => (
                      <li key={resultId}>
                        <div className="enrollment-item-heading">
                          <div><h4>{assessment.title}</h4>{assessment.description && <p className="enrollment-class">{assessment.description}</p>}</div>
                          <span className="grade-score">{formatScore(score)} / {formatScore(assessment.maxScore)}</span>
                        </div>
                        <p className="grade-assessment-meta">Trọng số {formatScore(assessment.weight)} · Cập nhật {formatDate(updatedAt)}</p>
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
    </section>
  )
}
