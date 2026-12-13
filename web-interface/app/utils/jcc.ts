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
  reports: {
    [project: string]: ProjectReport
  }
  _waifu_info: WaifuInformation
}

export interface WaifuInformation {
  repository: {
    owner: string
    repo: string
  },
  pull_request: {
    number: number
    title: string
    user: {
      login: string
      avatar_url: string
    }
    head: {
      sha: string
    }
    _links: {
      html: {
        href: string
      }
    }
  }
}

export function wasRemoved(issue: Issue): boolean {
  return issue.isError && (issue.message.includes("was removed") || issue.message.includes("no longer exists"))
}
