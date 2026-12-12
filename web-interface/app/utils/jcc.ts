export interface ClassReport {
  classIncompatibilities: Issue[]
  methodIncompatibilities: {
    [method: string]: Issue[]
  }
  fieldIncompatibilities: {
    [method: string]: Issue[]
  }
}

export interface ProjectReport {
  [clazz: string]: ClassReport
}

export interface Issue {
  message: string;
  isError: boolean
}

export interface JCCReport {
  [project: string]: ProjectReport
}

export function wasRemoved(issue: Issue): boolean {
  return issue.isError && (issue.message.includes("was removed") || issue.message.includes("no longer exists"))
}
