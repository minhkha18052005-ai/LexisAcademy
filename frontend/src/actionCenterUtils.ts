import type { TeacherClassGrades } from './grades.ts'

export type MissingAssessmentTask = {
  classId: string
  classCode: string
  className: string
  assessmentId: string
  assessmentTitle: string
  missingCount: number
  missingStudentNames: string[]
}

/**
 * Reports only absent results for assessments that already exist and active
 * enrollments returned by the teacher-scoped grades endpoint. The data model
 * has no grading deadline, so this intentionally does not label work overdue.
 */
export function getMissingAssessmentTasks(
  classes: TeacherClassGrades[],
): MissingAssessmentTask[] {
  const tasks: MissingAssessmentTask[] = []

  for (const trainingClass of classes) {
    for (const assessment of trainingClass.assessments) {
      const missingStudentNames = trainingClass.enrollments
        .filter((enrollment) => !enrollment.assessmentResults.some(
          (result) => result.assessmentId === assessment.id,
        ))
        .map((enrollment) => enrollment.student.fullName)

      if (missingStudentNames.length === 0) continue

      tasks.push({
        classId: trainingClass.id,
        classCode: trainingClass.code,
        className: trainingClass.name,
        assessmentId: assessment.id,
        assessmentTitle: assessment.title,
        missingCount: missingStudentNames.length,
        missingStudentNames,
      })
    }
  }

  return tasks
}
