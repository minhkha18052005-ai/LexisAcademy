import { useEffect, useState, type FormEvent } from 'react'
import { EmptyState } from './components/ui/EmptyState'
import { saveAssessmentResult } from './grades'
import {
  createLearningAssignment,
  createLearningQuestion,
  createLearningQuiz,
  deleteLearningAssignment,
  deleteLearningMaterial,
  downloadLearningFile,
  getParentLearning,
  publishLearningAssignment,
  getStudentLearning,
  getTeacherLearning,
  publishLearningAssignmentResults,
  publishLearningQuiz,
  publishLearningQuizResults,
  saveLearningQuizAnswer,
  startLearningQuiz,
  submitLearningQuizAttempt,
  submitLearningAssignment,
  summarizeProgramProgress,
  uploadLearningMaterial,
  type LearnerClass,
  type LearningQuizAttempt,
  type LearnerQuiz,
  type ParentLearning,
  type TeacherLearningClass,
} from './learning'

type LearningRole = 'ADMIN' | 'TRAINING_STAFF' | 'TEACHER' | 'STUDENT' | 'PARENT'

function displayDate(value: string | null) {
  if (!value) return 'Không đặt hạn'
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Có lỗi xảy ra. Vui lòng thử lại.'
}

function TeacherWorkspace({ accessToken, role }: { accessToken: string; role: LearningRole }) {
  const [classes, setClasses] = useState<TeacherLearningClass[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyKey, setBusyKey] = useState('')
  const [scores, setScores] = useState<Record<string, string>>({})
  const [feedback, setFeedback] = useState<Record<string, string>>({})
  const [reloadKey, setReloadKey] = useState(0)
  const [selectedClassId, setSelectedClassId] = useState('')

  const sortedClasses = [...classes].sort(
    (a, b) => (b.enrollments.length - a.enrollments.length) || a.code.localeCompare(b.code),
  )
  const activeClassId =
    selectedClassId && sortedClasses.some((c) => c.id === selectedClassId)
      ? selectedClassId
      : (sortedClasses[0]?.id ?? '')
  const visibleClasses = activeClassId
    ? sortedClasses.filter((c) => c.id === activeClassId)
    : sortedClasses

  function reload() {
    setLoading(true)
    setError('')
    setReloadKey((value) => value + 1)
  }

  useEffect(() => {
    let active = true
    getTeacherLearning(accessToken)
      .then((items) => { if (active) setClasses(items) })
      .catch((caught) => { if (active) setError(errorMessage(caught)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [accessToken, reloadKey])

  async function createMaterial(event: FormEvent<HTMLFormElement>, classId: string) {
    event.preventDefault()
    const form = event.currentTarget
    const body = new FormData(form)
    setBusyKey(`material:${classId}`)
    setError('')
    setNotice('')
    try {
      await uploadLearningMaterial(accessToken, classId, body)
      form.reset()
      setNotice('Đã đăng tài liệu cho lớp.')
      reload()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusyKey('')
    }
  }

  async function createAssignment(event: FormEvent<HTMLFormElement>, classId: string) {
    event.preventDefault()
    const form = event.currentTarget
    const body = new FormData(form)
    const dueValue = String(body.get('dueAt') ?? '')
    setBusyKey(`assignment:${classId}`)
    setError('')
    setNotice('')
    try {
      await createLearningAssignment(accessToken, classId, {
        title: String(body.get('title') ?? ''),
        description: String(body.get('description') ?? ''),
        dueAt: dueValue ? new Date(dueValue).toISOString() : null,
        maxScore: Number(body.get('maxScore') ?? 10),
        weight: Number(body.get('weight') ?? 1),
        isPublished: body.get('isPublished') === 'on',
      })
      form.reset()
      setNotice('Đã tạo bài tập và đầu điểm liên kết.')
      reload()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusyKey('')
    }
  }

  async function createQuestion(event: FormEvent<HTMLFormElement>, classId: string) {
    event.preventDefault()
    const form = event.currentTarget
    const body = new FormData(form)
    setBusyKey(`question:${classId}`)
    setError('')
    setNotice('')
    try {
      await createLearningQuestion(accessToken, classId, {
        prompt: String(body.get('prompt') ?? ''),
        options: ['optionA', 'optionB', 'optionC', 'optionD'].map((key) => String(body.get(key) ?? '').trim()),
        correctOptionIndex: Number(body.get('correctOptionIndex')),
      })
      form.reset()
      setNotice('Đã thêm câu hỏi vào ngân hàng của lớp.')
      reload()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusyKey('')
    }
  }

  async function createQuiz(event: FormEvent<HTMLFormElement>, classId: string) {
    event.preventDefault()
    const form = event.currentTarget
    const body = new FormData(form)
    const questionIds = body.getAll('questionIds').map(String)
    if (questionIds.length < 2) {
      setError('Chọn ít nhất hai câu hỏi để tạo bài kiểm tra.')
      return
    }
    const opensValue = String(body.get('opensAt') ?? '')
    const dueValue = String(body.get('dueAt') ?? '')
    setBusyKey(`quiz:${classId}`)
    setError('')
    setNotice('')
    try {
      await createLearningQuiz(accessToken, classId, {
        title: String(body.get('title') ?? ''),
        description: String(body.get('description') ?? ''),
        opensAt: opensValue ? new Date(opensValue).toISOString() : null,
        dueAt: dueValue ? new Date(dueValue).toISOString() : null,
        durationMinutes: Number(body.get('durationMinutes') ?? 30),
        attemptLimit: Number(body.get('attemptLimit') ?? 1),
        weight: Number(body.get('weight') ?? 1),
        questions: questionIds.map((questionId) => ({ questionId, points: 1 })),
      })
      form.reset()
      setNotice('Đã tạo bài kiểm tra ở trạng thái bản nháp.')
      reload()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusyKey('')
    }
  }

  async function publishQuiz(quizId: string) {
    setBusyKey(`quiz-publish:${quizId}`)
    setError('')
    setNotice('')
    try {
      await publishLearningQuiz(accessToken, quizId)
      setNotice('Đã công bố bài kiểm tra cho học viên trong lớp.')
      reload()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusyKey('')
    }
  }

  async function publishQuizResults(quizId: string) {
    setBusyKey(`quiz-results:${quizId}`)
    setError('')
    setNotice('')
    try {
      await publishLearningQuizResults(accessToken, quizId)
      setNotice('Đã công bố kết quả bài kiểm tra cho học viên và phụ huynh liên kết.')
      reload()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusyKey('')
    }
  }

  async function gradeSubmission(assignment: TeacherLearningClass['assignments'][number], submission: TeacherLearningClass['assignments'][number]['submissions'][number]) {
    const key = `${assignment.id}:${submission.enrollmentId}`
    const score = Number(scores[key] ?? submission.grade?.score ?? '')
    if (!Number.isFinite(score) || score < 0 || score > Number(assignment.assessment.maxScore)) {
      setError(`Điểm phải nằm trong khoảng 0 đến ${assignment.assessment.maxScore}.`)
      return
    }
    setBusyKey(`grade:${key}`)
    setError('')
    setNotice('')
    try {
      await saveAssessmentResult(accessToken, assignment.assessmentId, submission.enrollmentId, score, feedback[key] ?? submission.grade?.feedback ?? '')
      setNotice(`Đã lưu điểm cho ${submission.enrollment.student.fullName}.`)
      reload()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusyKey('')
    }
  }

  async function handleDeleteMaterial(materialId: string, title: string) {
    if (!window.confirm(`Xóa tài liệu “${title}”?`)) return
    setBusyKey(`del-mat:${materialId}`)
    setError('')
    setNotice('')
    try {
      await deleteLearningMaterial(accessToken, materialId)
      setNotice('Đã xóa tài liệu học tập.')
      reload()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusyKey('')
    }
  }

  async function handleDeleteAssignment(assignmentId: string, title: string) {
    if (!window.confirm(`Xóa bài tập “${title}”?`)) return
    setBusyKey(`del-asg:${assignmentId}`)
    setError('')
    setNotice('')
    try {
      await deleteLearningAssignment(accessToken, assignmentId)
      setNotice('Đã xóa bài tập.')
      reload()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusyKey('')
    }
  }

  async function publishAssignment(assignmentId: string) {
    setBusyKey(`publish:${assignmentId}`)
    setError('')
    setNotice('')
    try {
      await publishLearningAssignment(accessToken, assignmentId)
      setNotice('Đã công bố bài tập cho học viên và phụ huynh được liên kết.')
      reload()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusyKey('')
    }
  }

  async function publishAssignmentResults(assignmentId: string) {
    setBusyKey(`publish-results:${assignmentId}`)
    setError('')
    setNotice('')
    try {
      await publishLearningAssignmentResults(accessToken, assignmentId)
      setNotice('Điểm đã được công bố cho học viên và phụ huynh được liên kết.')
      reload()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusyKey('')
    }
  }

  async function download(path: string, filename: string) {
    const key = `dl:${path}`
    if (busyKey === key) return
    setBusyKey(key)
    setError('')
    try {
      await downloadLearningFile(accessToken, path, filename)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusyKey((current) => (current === key ? '' : current))
    }
  }

  return (
    <section className="enrollments-panel" aria-labelledby="learning-workspace-title">
      <div className="enrollments-heading">
        <div><p className="eyebrow">LMS · {role === 'TEACHER' ? 'GIẢNG DẠY' : 'ĐIỀU HÀNH'}</p><h2 id="learning-workspace-title">Học liệu và bài tập</h2></div>
        <span className="enrollment-count">{classes.length}</span>
      </div>
      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {notice && <p className="success-message" role="status">{notice}</p>}
      {!loading && sortedClasses.length > 1 && (
        <div className="v2-sub-tabs" style={{ marginBottom: 14 }}>
          {sortedClasses.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`v2-sub-tab${item.id === activeClassId ? ' is-active' : ''}`}
              onClick={() => setSelectedClassId(item.id)}
            >
              {item.code} ({item.enrollments.length} HV)
            </button>
          ))}
        </div>
      )}
      {loading ? <p className="enrollments-message">Đang tải nội dung lớp…</p> : sortedClasses.length === 0 ? (
        <p className="enrollments-message">Chưa có lớp được phân công hoặc quản lý.</p>
      ) : (
        <ul className="enrollment-list">
          {visibleClasses.map((trainingClass) => (
            <li className="enrollment-item" key={trainingClass.id}>
              <div className="enrollment-item-heading">
                <div><p className="enrollment-course-code">{trainingClass.course.code} · {trainingClass.code}</p><h3>{trainingClass.name}</h3></div>
                <span className="enrollment-count">{trainingClass.enrollments.length} học viên</span>
              </div>
              <p className="enrollment-class">{trainingClass.course.name}</p>

              <form className="teacher-assessment-form" onSubmit={(event) => void createMaterial(event, trainingClass.id)}>
                <h4>Đăng tài liệu / giáo án</h4>
                <label htmlFor={`material-title-${trainingClass.id}`}>Tên tài liệu</label>
                <input id={`material-title-${trainingClass.id}`} name="title" minLength={2} maxLength={160} required />
                <label htmlFor={`material-description-${trainingClass.id}`}>Mô tả</label>
                <input id={`material-description-${trainingClass.id}`} name="description" maxLength={4000} />
                <label htmlFor={`material-file-${trainingClass.id}`}>Tệp PDF, PNG, JPG hoặc DOCX, tối đa 15 MB</label>
                <input id={`material-file-${trainingClass.id}`} name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.docx" required />
                <button className="secondary-button" type="submit" disabled={busyKey === `material:${trainingClass.id}`}>
                  {busyKey === `material:${trainingClass.id}` ? 'Đang tải lên…' : 'Đăng tài liệu'}
                </button>
              </form>

              <div className="teacher-assessment-list">
                <h4>Tài liệu đã đăng</h4>
                {(trainingClass.materials ?? []).length === 0 ? <p className="enrollments-message">Chưa có tài liệu.</p> : (
                  <ul className="grade-assessment-list">
                    {(trainingClass.materials ?? []).map((material) => (
                      <li key={material.id}>
                        <div className="enrollment-item-heading"><div><strong>{material.title}</strong><p className="enrollment-class">{material.originalFilename}</p></div>
                          <div className="action-center-heading-actions">
                            <button className="secondary-button" type="button" disabled={busyKey === `dl:/materials/${encodeURIComponent(material.id)}/file`} onClick={() => void download(`/materials/${encodeURIComponent(material.id)}/file`, material.originalFilename)}>{busyKey === `dl:/materials/${encodeURIComponent(material.id)}/file` ? 'Đang tải…' : 'Tải tệp'}</button>
                            <button className="secondary-button" type="button" disabled={busyKey === `del-mat:${material.id}`} style={{ color: '#dc2626', borderColor: '#fca5a5' }} onClick={() => void handleDeleteMaterial(material.id, material.title)}>Xóa</button>
                          </div>
                        </div>
                        {material.description && <p className="enrollment-class">{material.description}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <form className="teacher-assessment-form" onSubmit={(event) => void createAssignment(event, trainingClass.id)}>
                <h4>Giao bài tập</h4>
                <label htmlFor={`assignment-title-${trainingClass.id}`}>Tên bài tập</label>
                <input id={`assignment-title-${trainingClass.id}`} name="title" minLength={2} maxLength={160} required />
                <label htmlFor={`assignment-description-${trainingClass.id}`}>Yêu cầu / hướng dẫn</label>
                <textarea id={`assignment-description-${trainingClass.id}`} name="description" maxLength={4000} rows={3} />
                <div className="teacher-assessment-numbers">
                  <div><label htmlFor={`assignment-due-${trainingClass.id}`}>Hạn nộp</label><input id={`assignment-due-${trainingClass.id}`} name="dueAt" type="datetime-local" /></div>
                  <div><label htmlFor={`assignment-max-${trainingClass.id}`}>Điểm tối đa</label><input id={`assignment-max-${trainingClass.id}`} name="maxScore" type="number" min="0.01" max="10000" step="0.01" defaultValue="10" required /></div>
                  <div><label htmlFor={`assignment-weight-${trainingClass.id}`}>Trọng số</label><input id={`assignment-weight-${trainingClass.id}`} name="weight" type="number" min="0.01" max="1000" step="0.01" defaultValue="1" required /></div>
                </div>
                <label className="checkbox-field"><input name="isPublished" type="checkbox" /> Công bố ngay cho học viên</label>
                <button className="secondary-button" type="submit" disabled={busyKey === `assignment:${trainingClass.id}`}>
                  {busyKey === `assignment:${trainingClass.id}` ? 'Đang tạo…' : 'Tạo bài tập'}
                </button>
              </form>

              <div className="teacher-assessment-list">
                <h4>Bài tập và bài nộp</h4>
                {(trainingClass.assignments ?? []).length === 0 ? <p className="enrollments-message">Chưa có bài tập.</p> : (
                  <ul className="grade-assessment-list">
                    {(trainingClass.assignments ?? []).map((assignment) => (
                      <li key={assignment.id}>
                        <div className="enrollment-item-heading">
                          <div><strong>{assignment.title}</strong><p className="enrollment-class">Hạn nộp: {displayDate(assignment.dueAt)} · tối đa {assignment.assessment.maxScore}</p></div>
                          <div className="action-center-heading-actions"><span className="status-badge">{assignment.isPublished ? 'Đã công bố' : 'Bản nháp'}</span>
                            {!assignment.isPublished && <button className="secondary-button" type="button" disabled={busyKey === `publish:${assignment.id}`} onClick={() => void publishAssignment(assignment.id)}>{busyKey === `publish:${assignment.id}` ? 'Đang công bố…' : 'Công bố'}</button>}
                            {assignment.submissions.length === 0 && <button className="secondary-button" type="button" disabled={busyKey === `del-asg:${assignment.id}`} style={{ color: '#dc2626', borderColor: '#fca5a5' }} onClick={() => void handleDeleteAssignment(assignment.id, assignment.title)}>Xóa</button>}
                          </div>
                        </div>
                        {assignment.description && <p className="enrollment-class">{assignment.description}</p>}
                        {assignment.submissions.length === 0 ? <p className="enrollments-message">Chưa có bài nộp.</p> : (
                          <ul className="teacher-grade-roster">
                            {assignment.submissions.map((submission) => {
                              const key = `${assignment.id}:${submission.enrollmentId}`
                              return (
                                <li key={submission.id}>
                                  <div className="teacher-grade-student"><strong>{submission.enrollment.student.fullName}</strong><span>Lần nộp {submission.attemptNumber} · {displayDate(submission.submittedAt)}{submission.late ? ' · Nộp trễ' : ''}</span>
                                    {submission.content && <p>{submission.content}</p>}
                                    {submission.originalFilename && <button className="secondary-button" type="button" disabled={busyKey === `dl:/submissions/${encodeURIComponent(submission.id)}/file`} onClick={() => void download(`/submissions/${encodeURIComponent(submission.id)}/file`, submission.originalFilename!)}>{busyKey === `dl:/submissions/${encodeURIComponent(submission.id)}/file` ? 'Đang tải…' : `Tải bài nộp: ${submission.originalFilename}`}</button>}
                                    {submission.grade && <span className="teacher-grade-current">{assignment.assessment.resultsPublished ? 'Điểm đã công bố' : 'Điểm chưa công bố'}: {submission.grade.score} / {assignment.assessment.maxScore}</span>}
                                  </div>
                                  <label htmlFor={`submission-score-${key}`}>Điểm</label>
                                  <input id={`submission-score-${key}`} type="number" min="0" max={Number(assignment.assessment.maxScore)} step="0.01" value={scores[key] ?? (submission.grade ? String(submission.grade.score) : '')} onChange={(event) => setScores((current) => ({ ...current, [key]: event.target.value }))} />
                                  <label htmlFor={`submission-feedback-${key}`}>Nhận xét</label>
                                  <input id={`submission-feedback-${key}`} maxLength={500} value={feedback[key] ?? submission.grade?.feedback ?? ''} onChange={(event) => setFeedback((current) => ({ ...current, [key]: event.target.value }))} />
                                  <button className="secondary-button teacher-grade-save" type="button" disabled={busyKey === `grade:${key}` || !scores[key] && !submission.grade} onClick={() => void gradeSubmission(assignment, submission)}>
                                    {busyKey === `grade:${key}` ? 'Đang lưu…' : submission.grade ? 'Cập nhật điểm' : 'Chấm bài'}
                                  </button>
                                </li>
                              )
                            })}
                          </ul>
                        )}
                        {!assignment.assessment.resultsPublished && assignment.submissions.some((submission) => submission.grade !== null) && <button className="secondary-button" type="button" disabled={busyKey === `publish-results:${assignment.id}`} onClick={() => void publishAssignmentResults(assignment.id)}>{busyKey === `publish-results:${assignment.id}` ? 'Đang công bố điểm…' : 'Công bố điểm'}</button>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <form className="teacher-assessment-form" onSubmit={(event) => void createQuestion(event, trainingClass.id)}>
                <h4>Thêm câu hỏi trắc nghiệm</h4>
                <label htmlFor={`question-prompt-${trainingClass.id}`}>Nội dung câu hỏi</label>
                <textarea id={`question-prompt-${trainingClass.id}`} name="prompt" minLength={5} maxLength={2000} rows={3} required />
                {['A', 'B', 'C', 'D'].map((label) => (
                  <div key={label}>
                    <label htmlFor={`question-option-${trainingClass.id}-${label}`}>Lựa chọn {label}</label>
                    <input id={`question-option-${trainingClass.id}-${label}`} name={`option${label}`} maxLength={500} required />
                  </div>
                ))}
                <label htmlFor={`question-correct-${trainingClass.id}`}>Đáp án đúng</label>
                <select id={`question-correct-${trainingClass.id}`} name="correctOptionIndex" defaultValue="0">
                  {['A', 'B', 'C', 'D'].map((label, index) => <option key={label} value={index}>{label}</option>)}
                </select>
                <button className="secondary-button" type="submit" disabled={busyKey === `question:${trainingClass.id}`}>
                  {busyKey === `question:${trainingClass.id}` ? 'Đang lưu…' : 'Thêm vào ngân hàng câu hỏi'}
                </button>
              </form>

              <section className="teacher-assessment-list" aria-label="Ngân hàng câu hỏi">
                <h4>Ngân hàng câu hỏi · {(trainingClass.questionBank ?? []).length}</h4>
                {(trainingClass.questionBank ?? []).length === 0 ? <p className="enrollments-message">Chưa có câu hỏi.</p> : (
                  <ul className="grade-assessment-list">
                    {trainingClass.questionBank?.map((question) => (
                      <li key={question.id}>
                        <strong>{question.prompt}</strong>
                        <p className="enrollment-class">{question.options.map((option, index) => `${String.fromCharCode(65 + index)}. ${option}${index === question.correctOptionIndex ? ' ✓' : ''}`).join(' · ')}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <form className="teacher-assessment-form" onSubmit={(event) => void createQuiz(event, trainingClass.id)}>
                <h4>Tạo bài kiểm tra trắc nghiệm</h4>
                <label htmlFor={`quiz-title-${trainingClass.id}`}>Tên bài kiểm tra</label>
                <input id={`quiz-title-${trainingClass.id}`} name="title" minLength={2} maxLength={160} required />
                <label htmlFor={`quiz-description-${trainingClass.id}`}>Hướng dẫn</label>
                <textarea id={`quiz-description-${trainingClass.id}`} name="description" maxLength={4000} rows={2} />
                <div className="teacher-assessment-numbers">
                  <div><label htmlFor={`quiz-opens-${trainingClass.id}`}>Mở từ</label><input id={`quiz-opens-${trainingClass.id}`} name="opensAt" type="datetime-local" /></div>
                  <div><label htmlFor={`quiz-due-${trainingClass.id}`}>Hạn làm</label><input id={`quiz-due-${trainingClass.id}`} name="dueAt" type="datetime-local" /></div>
                  <div><label htmlFor={`quiz-duration-${trainingClass.id}`}>Thời lượng (phút)</label><input id={`quiz-duration-${trainingClass.id}`} name="durationMinutes" type="number" min="1" max="180" defaultValue="30" required /></div>
                  <div><label htmlFor={`quiz-attempts-${trainingClass.id}`}>Số lượt tối đa</label><input id={`quiz-attempts-${trainingClass.id}`} name="attemptLimit" type="number" min="1" max="5" defaultValue="1" required /></div>
                  <div><label htmlFor={`quiz-weight-${trainingClass.id}`}>Trọng số điểm</label><input id={`quiz-weight-${trainingClass.id}`} name="weight" type="number" min="0.01" max="1000" step="0.01" defaultValue="1" required /></div>
                </div>
                <fieldset className="learning-quiz-question-picker">
                  <legend>Chọn ít nhất hai câu · mỗi câu 1 điểm</legend>
                  {(trainingClass.questionBank ?? []).length === 0 ? <p className="enrollments-message">Hãy thêm câu hỏi trước.</p> : trainingClass.questionBank?.map((question) => (
                    <label className="checkbox-field" key={question.id}>
                      <input name="questionIds" type="checkbox" value={question.id} />
                      {question.prompt}
                    </label>
                  ))}
                </fieldset>
                <button className="secondary-button" type="submit" disabled={busyKey === `quiz:${trainingClass.id}` || (trainingClass.questionBank ?? []).length < 2}>
                  {busyKey === `quiz:${trainingClass.id}` ? 'Đang tạo…' : 'Tạo bản nháp bài kiểm tra'}
                </button>
              </form>

              <section className="teacher-assessment-list" aria-label="Bài kiểm tra và lượt làm">
                <h4>Bài kiểm tra và kết quả</h4>
                {(trainingClass.quizzes ?? []).length === 0 ? <p className="enrollments-message">Chưa có bài kiểm tra.</p> : (
                  <ul className="grade-assessment-list">
                    {trainingClass.quizzes?.map((quiz) => (
                      <li key={quiz.id}>
                        <div className="enrollment-item-heading">
                          <div><strong>{quiz.title}</strong><p className="enrollment-class">{quiz.questions.length} câu · {quiz.durationMinutes} phút · tối đa {quiz.assessment.maxScore} điểm</p></div>
                          <div className="action-center-heading-actions">
                            <span className="status-badge">{quiz.isPublished ? 'Đã công bố' : 'Bản nháp'}</span>
                            {!quiz.isPublished && <button className="secondary-button" type="button" disabled={busyKey === `quiz-publish:${quiz.id}`} onClick={() => void publishQuiz(quiz.id)}>{busyKey === `quiz-publish:${quiz.id}` ? 'Đang công bố…' : 'Công bố bài kiểm tra'}</button>}
                          </div>
                        </div>
                        {quiz.description && <p className="enrollment-class">{quiz.description}</p>}
                        <p className="grade-assessment-meta">Mở: {displayDate(quiz.opensAt)} · Hạn: {displayDate(quiz.dueAt)} · {quiz.attemptLimit} lượt tối đa</p>
                        {quiz.attempts.length === 0 ? <p className="enrollments-message">Chưa có lượt làm bài.</p> : (
                          <ul className="teacher-grade-roster">
                            {quiz.attempts.map((attempt) => (
                              <li key={attempt.id}>
                                <div className="teacher-grade-student">
                                  <strong>{attempt.enrollment.student.fullName}</strong>
                                  <span>Lượt {attempt.attemptNumber} · {attempt.status === 'IN_PROGRESS' ? 'Đang làm' : attempt.status === 'EXPIRED' ? 'Hết giờ' : 'Đã nộp'} · {displayDate(attempt.submittedAt ?? attempt.startedAt)}</span>
                                  {attempt.status !== 'IN_PROGRESS' && <span className="teacher-grade-current">Điểm tự động: {attempt.score ?? '—'} / {quiz.assessment.maxScore}</span>}
                                  {attempt.answers.map((answer) => <p key={answer.questionId} className="enrollment-class">{answer.promptSnapshot} · Học viên chọn {answer.selectedOptionIndex === null ? 'chưa chọn' : String.fromCharCode(65 + answer.selectedOptionIndex)} · Đáp án đúng {String.fromCharCode(65 + answer.correctOptionIndex)}</p>)}
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                        {!quiz.assessment.resultsPublished && quiz.attempts.some((attempt) => attempt.score !== null) && <button className="secondary-button" type="button" disabled={busyKey === `quiz-results:${quiz.id}`} onClick={() => void publishQuizResults(quiz.id)}>{busyKey === `quiz-results:${quiz.id}` ? 'Đang công bố…' : 'Công bố điểm kiểm tra'}</button>}
                        {quiz.assessment.resultsPublished && <p className="success-message">Điểm đã được công bố.</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function LearnerClasses({ accessToken, role, classes, studentName, onSubmitted }: {
  accessToken: string
  role: 'STUDENT' | 'PARENT'
  classes: LearnerClass[]
  studentName?: string
  onSubmitted?: () => void
}) {
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState('')

  async function download(path: string, filename: string) {
    const key = `dl:${path}`
    if (busyId === key) return
    setBusyId(key)
    setError('')
    try {
      await downloadLearningFile(accessToken, path, filename)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusyId((current) => (current === key ? '' : current))
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>, assignmentId: string) {
    event.preventDefault()
    const form = event.currentTarget
    const body = new FormData(form)
    const content = String(body.get('content') ?? '').trim()
    if (!content) body.delete('content')
    setBusyId(assignmentId)
    setError('')
    setNotice('')
    try {
      await submitLearningAssignment(accessToken, assignmentId, body)
      form.reset()
      setNotice('Đã nộp bài. Lịch sử từng lần nộp được lưu lại.')
      onSubmitted?.()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusyId('')
    }
  }

  const programSummaries = summarizeProgramProgress(classes)
  const showProgramProgress = programSummaries.some((summary) => summary.programId !== null) || classes.length > 1

  return (
    <div className="learning-learner-list">
      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {notice && <p className="success-message" role="status">{notice}</p>}
      {showProgramProgress && (
        <section className="learning-program-summary" aria-label={studentName ? `Tổng hợp tiến độ theo chương trình của ${studentName}` : 'Tổng hợp tiến độ theo chương trình đào tạo'}>
          <div className="enrollments-heading">
            <div>
              <p className="eyebrow">TIẾN ĐỘ CHƯƠNG TRÌNH</p>
              <h3>Tổng hợp theo chương trình đào tạo</h3>
            </div>
            <span className="enrollment-count">{programSummaries.length} chương trình</span>
          </div>
          <ul className="enrollment-list">
            {programSummaries.map((program) => (
              <li className="enrollment-item" key={`${studentName ?? 'self'}:${program.programId ?? 'unassigned'}`}>
                <div className="enrollment-item-heading">
                  <div>
                    {program.programCode && <p className="enrollment-course-code">{program.programCode}</p>}
                    <h4>{program.programName}</h4>
                  </div>
                  <span className="enrollment-count">{program.completedClasses}/{program.totalClasses} lớp hoàn thành</span>
                </div>
                <div className="learning-progress-grid">
                  <div>
                    <span>Chuyên cần chung</span>
                    <strong>{program.attendance.attendanceRatePercent === null ? 'Chưa có dữ liệu' : `${program.attendance.attendanceRatePercent}%`}</strong>
                    <small>{program.attendance.attendedSessions}/{program.attendance.markedSessions} buổi thường</small>
                  </div>
                  <div>
                    <span>Bài tập</span>
                    <strong>{program.assignments.submittedCount}/{program.assignments.publishedCount} đã nộp</strong>
                    <small>Tổng trên {program.totalClasses} lớp</small>
                  </div>
                  <div>
                    <span>Bài kiểm tra</span>
                    <strong>{program.quizzes.submittedCount}/{program.quizzes.publishedCount} đã nộp</strong>
                    <small>{program.publishedGradeCount} điểm đã công bố</small>
                  </div>
                  <div>
                    <span>Chứng nhận nội bộ</span>
                    <strong>{program.certificateCount} đã cấp</strong>
                    <small>Cấp theo lớp hoàn thành</small>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {classes.length === 0 ? (
        <EmptyState
          kind="classes"
          title="Chưa có lớp học có nội dung được công bố."
          description="Tài liệu, bài tập và bài kiểm tra sẽ hiển thị ngay khi giáo viên đăng tải."
        />
      ) : (
        <ul className="enrollment-list">
          {classes.map((classInfo) => {
            return (
            <li className="enrollment-item v2-lms-class-card v2-scroll-reveal" key={`${studentName ?? ''}:${classInfo.enrollmentId}`}>
              {studentName && <p className="eyebrow">HỌC VIÊN · {studentName}</p>}
              <div className="enrollment-item-heading"><div><p className="enrollment-course-code">{classInfo.trainingClass.course.code} · {classInfo.trainingClass.code}</p><h3>{classInfo.trainingClass.name}</h3></div><span className="enrollment-count">{classInfo.assignments.length} bài tập</span></div>
              <p className="enrollment-class">{classInfo.trainingClass.course.name}</p>
              <section className="learning-progress-summary" aria-label={`Tiến độ học tập lớp ${classInfo.trainingClass.name}`}>
                <h4>Tiến độ học tập</h4>
                <div className="learning-progress-grid">
                  <div><span>Chuyên cần</span><strong>{classInfo.progress.attendance.attendanceRatePercent === null ? 'Chưa có dữ liệu' : `${classInfo.progress.attendance.attendanceRatePercent}%`}</strong><small>{classInfo.progress.attendance.attendedSessions}/{classInfo.progress.attendance.markedSessions} buổi · vắng {classInfo.progress.attendance.absentSessions} · phép {classInfo.progress.attendance.excusedSessions}</small></div>
                  <div><span>Bài tập</span><strong>{classInfo.progress.assignments.submittedCount}/{classInfo.progress.assignments.publishedCount} đã nộp</strong><small>Theo số bài đã công bố</small></div>
                  <div><span>Bài kiểm tra</span><strong>{classInfo.progress.quizzes.submittedCount}/{classInfo.progress.quizzes.publishedCount} đã nộp</strong><small>Theo lượt kiểm tra đã nộp</small></div>
                  <div><span>Kết quả</span><strong>{classInfo.progress.publishedGradeCount} điểm đã công bố</strong><small>Điểm nháp không được tính</small></div>
                </div>
              </section>
              <section className="teacher-assessment-list" aria-label="Tài liệu lớp học">
                <h4>Tài liệu và giáo án</h4>
                {classInfo.materials.length === 0 ? <EmptyState kind="materials" title="Chưa có tài liệu được đăng." compact /> : (
                  <ul className="grade-assessment-list">
                    {classInfo.materials.map((material) => (
                      <li key={material.id}><div className="enrollment-item-heading"><div><strong>{material.title}</strong><p className="enrollment-class">{material.description || material.originalFilename}</p></div><button className="secondary-button" type="button" disabled={busyId === `dl:/materials/${encodeURIComponent(material.id)}/file`} onClick={() => void download(`/materials/${encodeURIComponent(material.id)}/file`, material.originalFilename)}>{busyId === `dl:/materials/${encodeURIComponent(material.id)}/file` ? 'Đang tải…' : 'Tải tài liệu'}</button></div></li>
                    ))}
                  </ul>
                )}
              </section>
              <section className="teacher-assessment-list" aria-label="Bài tập">
                <h4>Bài tập</h4>
                {classInfo.assignments.length === 0 ? <EmptyState kind="assignments" title="Chưa có bài tập được giao." compact /> : (
                  <ul className="grade-assessment-list">
                    {classInfo.assignments.map((assignment) => (
                      <li key={assignment.id}>
                        <div className="enrollment-item-heading"><div><h4>{assignment.title}</h4>{assignment.description && <p className="enrollment-class">{assignment.description}</p>}</div><span className="status-badge">Hạn: {displayDate(assignment.dueAt)}</span></div>
                        <p className="grade-assessment-meta">Điểm tối đa {assignment.maxScore}{assignment.grade && ` · Điểm: ${assignment.grade.score}`}</p>
                        {assignment.grade?.feedback && <p className="grade-feedback">Nhận xét: {assignment.grade.feedback}</p>}
                        {assignment.submissions.map((submission) => (
                          <div className="learning-submission-history" key={submission.id}>
                            <p className="grade-assessment-meta">Lần nộp {submission.attemptNumber} · {displayDate(submission.submittedAt)}{submission.late ? ' · Nộp trễ' : ''}</p>
                            {submission.content && <p>{submission.content}</p>}
                            {submission.originalFilename && <button className="secondary-button" type="button" disabled={busyId === `dl:/submissions/${encodeURIComponent(submission.id)}/file`} onClick={() => void download(`/submissions/${encodeURIComponent(submission.id)}/file`, submission.originalFilename!)}>{busyId === `dl:/submissions/${encodeURIComponent(submission.id)}/file` ? 'Đang tải…' : 'Tải tệp đã nộp'}</button>}
                          </div>
                        ))}
                        {role === 'STUDENT' && !assignment.grade && (
                          <form className="teacher-assessment-form" onSubmit={(event) => void submit(event, assignment.id)}>
                            <label htmlFor={`submission-content-${assignment.id}`}>{assignment.submissionCount ? 'Nội dung nộp lại' : 'Nội dung bài làm'}</label>
                            <textarea id={`submission-content-${assignment.id}`} name="content" maxLength={20000} rows={4} />
                            <label htmlFor={`submission-file-${assignment.id}`}>Tệp đính kèm PDF, PNG, JPG hoặc DOCX, tối đa 15 MB (không bắt buộc nếu đã nhập nội dung)</label>
                            <input id={`submission-file-${assignment.id}`} name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.docx" />
                            <button className="secondary-button" type="submit" disabled={busyId === assignment.id}>{busyId === assignment.id ? 'Đang nộp…' : assignment.submissionCount ? 'Nộp lại bài' : 'Nộp bài'}</button>
                          </form>
                        )}
                        {role === 'PARENT' && assignment.submissionCount > 0 && <p className="success-message">Đã nộp {assignment.submissionCount} lần{assignment.grade ? ' · đã có điểm' : ' · đang chờ chấm'}.</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section className="teacher-assessment-list" aria-label="Bài kiểm tra trắc nghiệm">
                <h4>Bài kiểm tra</h4>
                {(classInfo.quizzes ?? []).length === 0 ? <p className="enrollments-message">Chưa có bài kiểm tra được công bố.</p> : (
                  <ul className="grade-assessment-list">
                    {classInfo.quizzes?.map((quiz) => (
                      <li key={quiz.id}>
                        <div className="enrollment-item-heading"><div><h4>{quiz.title}</h4>{quiz.description && <p className="enrollment-class">{quiz.description}</p>}</div><span className="status-badge">{quiz.durationMinutes} phút</span></div>
                        <p className="grade-assessment-meta">Mở: {displayDate(quiz.opensAt)} · Hạn: {displayDate(quiz.dueAt)} · {quiz.attemptCount}/{quiz.attemptLimit} lượt · {quiz.latestAttempt?.status === 'IN_PROGRESS' ? 'Đang làm' : quiz.latestAttempt?.status === 'EXPIRED' ? 'Hết giờ' : quiz.latestAttempt ? 'Đã nộp' : 'Chưa làm'}</p>
                        {quiz.latestAttempt?.score !== null && quiz.latestAttempt?.score !== undefined && <p className="teacher-grade-current">Điểm đã công bố: {quiz.latestAttempt.score} / {quiz.maxScore}</p>}
                        {role === 'STUDENT' ? (
                          <LearnerQuizCard accessToken={accessToken} quiz={quiz} />
                        ) : (
                          quiz.latestAttempt && <p className="success-message">Con đã {quiz.latestAttempt.status === 'IN_PROGRESS' ? 'bắt đầu' : quiz.latestAttempt.status === 'EXPIRED' ? 'hết giờ ở' : 'nộp'} lượt {quiz.latestAttempt.attemptNumber}{quiz.latestAttempt.score !== null ? ` · điểm ${quiz.latestAttempt.score}` : ''}.</p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export default function LearningWorkspace({ accessToken, role }: { accessToken: string; role: LearningRole }) {
  if (role === 'TEACHER' || role === 'TRAINING_STAFF' || role === 'ADMIN') {
    return <TeacherWorkspace accessToken={accessToken} role={role} />
  }

  if (role === 'STUDENT') {
    return <StudentLearningWorkspace accessToken={accessToken} />
  }
  return <ParentLearningWorkspace accessToken={accessToken} />
}

function StudentLearningWorkspace({ accessToken }: { accessToken: string }) {
  const [classes, setClasses] = useState<LearnerClass[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  function reload() {
    setLoading(true)
    setError('')
    setReloadKey((value) => value + 1)
  }
  useEffect(() => {
    let active = true
    getStudentLearning(accessToken).then((items) => { if (active) setClasses(items) }).catch((caught) => { if (active) setError(errorMessage(caught)) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [accessToken, reloadKey])
  return (
    <section className="enrollments-panel" aria-labelledby="student-learning-title">
      <div className="enrollments-heading"><div><p className="eyebrow">HỌC TẬP</p><h2 id="student-learning-title">Tài liệu và bài tập của tôi</h2></div><button className="secondary-button" type="button" onClick={reload}>Tải lại</button></div>
      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {loading ? <p className="enrollments-message">Đang tải nội dung…</p> : <LearnerClasses key={reloadKey} accessToken={accessToken} role="STUDENT" classes={classes} onSubmitted={reload} />}
    </section>
  )
}

function ParentLearningWorkspace({ accessToken }: { accessToken: string }) {
  const [children, setChildren] = useState<ParentLearning[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    getParentLearning(accessToken).then((items) => { if (active) setChildren(items) }).catch((caught) => { if (active) setError(errorMessage(caught)) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [accessToken])
  return (
    <section className="enrollments-panel" aria-labelledby="parent-learning-title">
      <div className="enrollments-heading"><div><p className="eyebrow">GIA ĐÌNH</p><h2 id="parent-learning-title">Học liệu và bài tập của con</h2></div><span className="enrollment-count">{children.length}</span></div>
      <p className="enrollments-message">Chỉ hiển thị học viên đã liên kết với tài khoản phụ huynh này.</p>
      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {loading ? <p className="enrollments-message">Đang tải nội dung…</p> : children.length === 0 ? <p className="enrollments-message">Chưa có học viên được liên kết.</p> : children.map((child) => <LearnerClasses key={child.student.id} accessToken={accessToken} role="PARENT" classes={child.classes} studentName={child.student.fullName} />)}
    </section>
  )
}

function LearnerQuizCard({ accessToken, quiz }: {
  accessToken: string
  quiz: LearnerQuiz
}) {
  const [attempt, setAttempt] = useState<LearningQuizAttempt | null>(null)
  const [busy, setBusy] = useState(false)
  const [busyQuestion, setBusyQuestion] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [now, setNow] = useState(0)

  useEffect(() => {
    const initialTimer = window.setTimeout(() => setNow(Date.now()), 0)
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => {
      window.clearTimeout(initialTimer)
      window.clearInterval(timer)
    }
  }, [])

  async function startOrResume() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      setAttempt(await startLearningQuiz(accessToken, quiz.id))
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  async function chooseAnswer(questionId: string, selectedOptionIndex: number) {
    if (!attempt || attempt.status !== 'IN_PROGRESS' || busyQuestion) return
    const previous = attempt
    setBusyQuestion(questionId)
    setError('')
    setAttempt({
      ...previous,
      questions: previous.questions.map((question) => question.id === questionId
        ? { ...question, selectedOptionIndex }
        : question),
    })
    try {
      await saveLearningQuizAnswer(accessToken, attempt.id, questionId, selectedOptionIndex)
    } catch (caught) {
      setAttempt(previous)
      setError(errorMessage(caught))
    } finally {
      setBusyQuestion('')
    }
  }

  async function submitAttempt() {
    if (!attempt || attempt.status !== 'IN_PROGRESS' || busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const submitted = await submitLearningQuizAttempt(accessToken, attempt.id)
      setAttempt(submitted)
      setNotice(submitted.status === 'EXPIRED'
        ? 'Đã hết giờ. Bài làm đã được chấm tự động.'
        : 'Đã nộp bài và chấm tự động.')
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const deadline = attempt
    ? Math.min(new Date(attempt.expiresAt).getTime(), quiz.dueAt ? new Date(quiz.dueAt).getTime() : Number.POSITIVE_INFINITY)
    : 0
  const remainingSeconds = attempt?.status === 'IN_PROGRESS' ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0
  const remainingLabel = `${Math.floor(remainingSeconds / 60).toString().padStart(2, '0')}:${(remainingSeconds % 60).toString().padStart(2, '0')}`
  const latestIsActive = quiz.latestAttempt?.status === 'IN_PROGRESS'
  const isTooEarly = Boolean(quiz.opensAt && now < new Date(quiz.opensAt).getTime())
  const isPastDue = Boolean(quiz.dueAt && now >= new Date(quiz.dueAt).getTime())
  const noAttemptsLeft = quiz.attemptCount >= quiz.attemptLimit && !latestIsActive

  if (!attempt) {
    return (
      <div className="learning-quiz-card">
        {error && <p className="enrollments-error" role="alert">{error}</p>}
        <p className="enrollment-class">{latestIsActive ? 'Có lượt làm đang dở, bạn có thể tiếp tục.' : `Bài làm được tối đa ${quiz.attemptLimit} lượt.`}</p>
        <button className="secondary-button" type="button" onClick={() => void startOrResume()} disabled={busy || isTooEarly || (isPastDue && !latestIsActive) || noAttemptsLeft}>
          {busy ? 'Đang mở bài…' : latestIsActive ? 'Tiếp tục lượt làm' : noAttemptsLeft ? 'Đã hết lượt làm' : isTooEarly ? `Mở lúc ${displayDate(quiz.opensAt)}` : 'Bắt đầu lượt làm'}
        </button>
      </div>
    )
  }

  return (
    <div className="learning-quiz-card">
      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {notice && <p className="success-message" role="status">{notice}</p>}
      {attempt.status === 'IN_PROGRESS' ? (
        <>
          <p className="learning-quiz-timer" role="timer" aria-live="off">Lượt {attempt.attemptNumber} · Còn lại {remainingLabel}</p>
          <ol className="learning-quiz-question-list">
            {attempt.questions.map((question, questionIndex) => (
              <li className="learning-quiz-question" key={question.id}>
                <h5>{questionIndex + 1}. {question.prompt}</h5>
                <fieldset disabled={busy || Boolean(busyQuestion)}>
                  <legend>Chọn một đáp án</legend>
                  {question.options.map((option, optionIndex) => (
                    <label className="checkbox-field" key={`${question.id}:${optionIndex}`}>
                      <input
                        type="radio"
                        name={`quiz-${attempt.id}-${question.id}`}
                        value={optionIndex}
                        checked={question.selectedOptionIndex === optionIndex}
                        onChange={() => void chooseAnswer(question.id, optionIndex)}
                      />
                      <span>{String.fromCharCode(65 + optionIndex)}. {option}</span>
                    </label>
                  ))}
                </fieldset>
              </li>
            ))}
          </ol>
          <button className="secondary-button" type="button" onClick={() => void submitAttempt()} disabled={busy || Boolean(busyQuestion)}>
            {busy || busyQuestion ? 'Đang lưu bài làm…' : remainingSeconds === 0 ? 'Hết giờ · nộp bài' : 'Nộp bài kiểm tra'}
          </button>
        </>
      ) : (
        <p className="success-message">{attempt.status === 'EXPIRED' ? 'Lượt làm đã hết giờ.' : 'Lượt làm đã được nộp.'}{attempt.score === null ? ' Điểm sẽ hiển thị sau khi giáo viên công bố.' : ` Điểm: ${attempt.score}.`}</p>
      )}
    </div>
  )
}
