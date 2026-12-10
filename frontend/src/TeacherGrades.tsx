import { useEffect, useState } from 'react'
import {
  createClassAssessment,
  getAssignedClassGrades,
  saveAssessmentResult,
  saveEnrollmentGrade,
  type TeacherClassGrades,
} from './grades'

type AssessmentForm = { title: string; description: string; maxScore: string; weight: string }
const emptyAssessment: AssessmentForm = { title: '', description: '', maxScore: '10', weight: '1' }
const resultKey = (assessmentId: string, enrollmentId: string) => `${assessmentId}:${enrollmentId}`

export default function TeacherGrades({ accessToken }: { accessToken: string }) {
  const [classes, setClasses] = useState<TeacherClassGrades[]>([])
  const [scores, setScores] = useState<Record<string, string>>({})
  const [feedback, setFeedback] = useState<Record<string, string>>({})
  const [assessmentForms, setAssessmentForms] = useState<Record<string, AssessmentForm>>({})
  const [assessmentScores, setAssessmentScores] = useState<Record<string, string>>({})
  const [assessmentFeedback, setAssessmentFeedback] = useState<Record<string, string>>({})
  const [isLoading, setIsLoading] = useState(true)
  const [savingId, setSavingId] = useState('')
  const [creatingClassId, setCreatingClassId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    getAssignedClassGrades(accessToken)
      .then((items) => {
        if (!active) return
        setClasses(items)
        const initialScores: Record<string, string> = {}
        const initialFeedback: Record<string, string> = {}
        const initialAssessmentScores: Record<string, string> = {}
        const initialAssessmentFeedback: Record<string, string> = {}
        for (const trainingClass of items) {
          for (const enrollment of trainingClass.enrollments) {
            initialScores[enrollment.id] = enrollment.grade ? String(enrollment.grade.score) : ''
            initialFeedback[enrollment.id] = enrollment.grade?.feedback ?? ''
            for (const result of enrollment.assessmentResults) {
              const key = resultKey(result.assessmentId, enrollment.id)
              initialAssessmentScores[key] = String(result.score)
              initialAssessmentFeedback[key] = result.feedback ?? ''
            }
          }
        }
        setScores(initialScores)
        setFeedback(initialFeedback)
        setAssessmentScores(initialAssessmentScores)
        setAssessmentFeedback(initialAssessmentFeedback)
      })
      .catch((caughtError: unknown) => {
        if (active) setError(caughtError instanceof Error ? caughtError.message : 'Không thể tải danh sách lớp')
      })
      .finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [accessToken])

  async function handleCreateAssessment(trainingClass: TeacherClassGrades) {
    const form = assessmentForms[trainingClass.id] ?? emptyAssessment
    const maxScore = Number(form.maxScore)
    const weight = Number(form.weight)
    if (!form.title.trim() || !Number.isFinite(maxScore) || maxScore <= 0 || !Number.isFinite(weight) || weight <= 0) {
      setError('Nhập tên bài đánh giá, thang điểm và trọng số hợp lệ.')
      return
    }

    setError('')
    setNotice('')
    setCreatingClassId(trainingClass.id)
    try {
      const assessment = await createClassAssessment(accessToken, trainingClass.id, {
        title: form.title.trim(),
        description: form.description.trim(),
        maxScore,
        weight,
      })
      setClasses((current) => current.map((item) => item.id === trainingClass.id
        ? { ...item, assessments: [...item.assessments, assessment] }
        : item))
      setAssessmentForms((current) => ({ ...current, [trainingClass.id]: emptyAssessment }))
      setNotice(`Đã tạo bài đánh giá “${assessment.title}”.`)
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể tạo bài đánh giá')
    } finally {
      setCreatingClassId('')
    }
  }

  async function handleSaveAssessment(assessmentId: string, enrollmentId: string, maxScore: number) {
    const key = resultKey(assessmentId, enrollmentId)
    const score = Number(assessmentScores[key])
    if (!Number.isFinite(score) || score < 0 || score > maxScore) {
      setError(`Điểm phải nằm trong khoảng 0 đến ${maxScore}.`)
      return
    }

    setError('')
    setNotice('')
    setSavingId(key)
    try {
      const result = await saveAssessmentResult(
        accessToken,
        assessmentId,
        enrollmentId,
        score,
        assessmentFeedback[key] ?? '',
      )
      setClasses((current) => current.map((trainingClass) => ({
        ...trainingClass,
        enrollments: trainingClass.enrollments.map((enrollment) => {
          if (enrollment.id !== enrollmentId) return enrollment
          const otherResults = enrollment.assessmentResults.filter((item) => item.assessmentId !== assessmentId)
          const assessment = trainingClass.assessments.find((item) => item.id === assessmentId)
          return {
            ...enrollment,
            assessmentResults: [...otherResults, { ...result, assessment: assessment! }],
          }
        }),
      })))
      setNotice('Đã lưu điểm bài đánh giá.')
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể lưu điểm')
    } finally {
      setSavingId('')
    }
  }

  async function handleSaveOverallGrade(enrollmentId: string) {
    const score = Number(scores[enrollmentId])
    if (!Number.isFinite(score) || score < 0 || score > 10) {
      setError('Điểm tổng kết phải nằm trong khoảng 0 đến 10.')
      return
    }

    setError('')
    setNotice('')
    setSavingId(enrollmentId)
    try {
      const grade = await saveEnrollmentGrade(accessToken, enrollmentId, score, feedback[enrollmentId] ?? '')
      setClasses((current) => current.map((trainingClass) => ({
        ...trainingClass,
        enrollments: trainingClass.enrollments.map((enrollment) =>
          enrollment.id === enrollmentId ? { ...enrollment, grade } : enrollment,
        ),
      })))
      setNotice('Đã lưu điểm tổng kết.')
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể lưu điểm tổng kết')
    } finally {
      setSavingId('')
    }
  }

  return (
    <section className="enrollments-panel" aria-labelledby="teacher-grades-title">
      <div className="enrollments-heading">
        <div><p className="eyebrow">GIẢNG DẠY</p><h2 id="teacher-grades-title">Bài đánh giá và kết quả học tập</h2></div>
        <span className="enrollment-count">{classes.length}</span>
      </div>
      <p className="enrollments-message">Tạo nhiều bài đánh giá cho từng lớp, nhập điểm theo thang điểm riêng và theo dõi điểm trung bình có trọng số. Điểm tổng kết cũ vẫn được giữ lại.</p>
      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {notice && <p className="success-message" role="status">{notice}</p>}
      {isLoading ? <p className="enrollments-message">Đang tải lớp được phân công…</p> : classes.length === 0 ? (
        <p className="enrollments-message">Chưa có lớp được phân công.</p>
      ) : (
        <ul className="enrollment-list">
          {classes.map((trainingClass) => (
            <li className="enrollment-item teacher-grade-class" key={trainingClass.id}>
              <div className="enrollment-item-heading">
                <div><p className="enrollment-course-code">{trainingClass.course.code} · {trainingClass.code}</p><h3>{trainingClass.name}</h3></div>
                <span className="enrollment-count">{trainingClass.enrollments.length}</span>
              </div>
              <p className="enrollment-class">{trainingClass.course.name}</p>

              <form className="teacher-assessment-form" onSubmit={(event) => { event.preventDefault(); void handleCreateAssessment(trainingClass) }}>
                <h4>Tạo bài đánh giá</h4>
                <label htmlFor={`assessment-title-${trainingClass.id}`}>Tên bài đánh giá</label>
                <input
                  id={`assessment-title-${trainingClass.id}`}
                  maxLength={120}
                  value={(assessmentForms[trainingClass.id] ?? emptyAssessment).title}
                  onChange={(event) => setAssessmentForms((current) => ({
                    ...current,
                    [trainingClass.id]: { ...(current[trainingClass.id] ?? emptyAssessment), title: event.target.value },
                  }))}
                  required
                />
                <label htmlFor={`assessment-description-${trainingClass.id}`}>Mô tả (không bắt buộc)</label>
                <input
                  id={`assessment-description-${trainingClass.id}`}
                  maxLength={2000}
                  value={(assessmentForms[trainingClass.id] ?? emptyAssessment).description}
                  onChange={(event) => setAssessmentForms((current) => ({
                    ...current,
                    [trainingClass.id]: { ...(current[trainingClass.id] ?? emptyAssessment), description: event.target.value },
                  }))}
                />
                <div className="teacher-assessment-numbers">
                  <div><label htmlFor={`assessment-max-${trainingClass.id}`}>Thang điểm</label><input id={`assessment-max-${trainingClass.id}`} type="number" min="0.01" max="10000" step="0.01" value={(assessmentForms[trainingClass.id] ?? emptyAssessment).maxScore} onChange={(event) => setAssessmentForms((current) => ({ ...current, [trainingClass.id]: { ...(current[trainingClass.id] ?? emptyAssessment), maxScore: event.target.value } }))} required /></div>
                  <div><label htmlFor={`assessment-weight-${trainingClass.id}`}>Trọng số</label><input id={`assessment-weight-${trainingClass.id}`} type="number" min="0.01" max="1000" step="0.01" value={(assessmentForms[trainingClass.id] ?? emptyAssessment).weight} onChange={(event) => setAssessmentForms((current) => ({ ...current, [trainingClass.id]: { ...(current[trainingClass.id] ?? emptyAssessment), weight: event.target.value } }))} required /></div>
                </div>
                <p className="enrollments-message">Trọng số dùng để tính trung bình các bài đã chấm, không cần cộng thành 100.</p>
                <button className="secondary-button" type="submit" disabled={creatingClassId === trainingClass.id}>
                  {creatingClassId === trainingClass.id ? 'Đang tạo…' : 'Tạo bài đánh giá'}
                </button>
              </form>

              {trainingClass.assessments.length === 0 ? <p className="enrollments-message">Lớp chưa có bài đánh giá.</p> : (
                <ul className="teacher-assessment-list">
                  {trainingClass.assessments.map((assessment) => (
                    <li className="teacher-assessment-card" key={assessment.id}>
                      <div className="enrollment-item-heading">
                        <div><h4>{assessment.title}</h4>{assessment.description && <p className="enrollment-class">{assessment.description}</p>}</div>
                        <span className="enrollment-count">Tối đa {Number(assessment.maxScore)} · trọng số {Number(assessment.weight)}</span>
                      </div>
                      {trainingClass.enrollments.length === 0 ? <p className="enrollments-message">Chưa có học viên được xác nhận.</p> : (
                        <ul className="teacher-grade-roster">
                          {trainingClass.enrollments.map(({ id, student, assessmentResults }) => {
                            const key = resultKey(assessment.id, id)
                            const result = assessmentResults.find((item) => item.assessmentId === assessment.id)
                            return (
                              <li key={id}>
                                <div className="teacher-grade-student"><strong>{student.fullName}</strong><span>{student.email}</span>{result && <span className="teacher-grade-current">Điểm đã lưu: {Number(result.score)} / {Number(assessment.maxScore)}</span>}</div>
                                <label htmlFor={`assessment-score-${key}`}>Điểm</label>
                                <input id={`assessment-score-${key}`} type="number" min="0" max={Number(assessment.maxScore)} step="0.01" value={assessmentScores[key] ?? ''} onChange={(event) => setAssessmentScores((current) => ({ ...current, [key]: event.target.value }))} required />
                                <label htmlFor={`assessment-feedback-${key}`}>Nhận xét (không bắt buộc)</label>
                                <input id={`assessment-feedback-${key}`} maxLength={500} value={assessmentFeedback[key] ?? ''} onChange={(event) => setAssessmentFeedback((current) => ({ ...current, [key]: event.target.value }))} />
                                <button className="secondary-button teacher-grade-save" type="button" disabled={savingId === key || !assessmentScores[key]} onClick={() => void handleSaveAssessment(assessment.id, id, Number(assessment.maxScore))}>
                                  {savingId === key ? 'Đang lưu…' : result ? 'Cập nhật điểm' : 'Lưu điểm'}
                                </button>
                              </li>
                            )
                          })}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              <details className="teacher-legacy-grades">
                <summary>Điểm tổng kết lớp (tương thích dữ liệu cũ)</summary>
                {trainingClass.enrollments.length === 0 ? <p className="enrollments-message">Chưa có học viên được xác nhận.</p> : (
                  <ul className="teacher-grade-roster">
                    {trainingClass.enrollments.map(({ id, student, grade }) => (
                      <li key={id}>
                        <div className="teacher-grade-student"><strong>{student.fullName}</strong><span>{student.email}</span>{grade && <span className="teacher-grade-current">Điểm đã lưu: {Number(grade.score)} / 10</span>}</div>
                        <label htmlFor={`grade-${id}`}>Điểm (0–10)</label>
                        <input id={`grade-${id}`} type="number" min="0" max="10" step="0.01" value={scores[id] ?? ''} onChange={(event) => setScores((current) => ({ ...current, [id]: event.target.value }))} />
                        <label htmlFor={`feedback-${id}`}>Nhận xét</label>
                        <input id={`feedback-${id}`} maxLength={500} value={feedback[id] ?? ''} onChange={(event) => setFeedback((current) => ({ ...current, [id]: event.target.value }))} />
                        <button className="secondary-button teacher-grade-save" type="button" disabled={savingId === id || !scores[id]} onClick={() => void handleSaveOverallGrade(id)}>{savingId === id ? 'Đang lưu…' : 'Lưu điểm tổng kết'}</button>
                      </li>
                    ))}
                  </ul>
                )}
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
