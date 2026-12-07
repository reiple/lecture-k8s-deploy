const chapters = [
  { id: 'docker', label: 'Docker 이미지', subtitle: '빌드와 로컬 실행', tone: 'mint' },
  { id: 'registry', label: '비공개 Registry', subtitle: '인증과 이미지 업로드', tone: 'sky' },
  { id: 'kubernetes', label: 'Kubernetes 매니페스트', subtitle: '리소스 정의와 수동 배포', tone: 'blue' },
  { id: 'runner', label: 'Self-hosted Runner', subtitle: 'Runner 등록 및 연결', tone: 'violet' },
  { id: 'actions', label: 'GitHub Actions', subtitle: '이미지 빌드와 자동 배포', tone: 'mint' },
  { id: 'pull-request', label: 'PR 병합', subtitle: 'PR 생성부터 배포 확인까지', tone: 'sky' },
];

const githubScreenSources = {
  branch: 'https://docs.github.com/en/pull-requests/how-tos/create-pull-requests/creating-a-pull-request',
  merge: 'https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/merging-a-pull-request',
  actions: 'https://docs.github.com/en/actions/get-started/quickstart#viewing-your-workflow-results',
};

const deployment = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: deploy-lab
spec:
  replicas: 2
  selector:
    matchLabels:
      app: deploy-lab
  template:
    metadata:
      labels:
        app: deploy-lab
    spec:
      imagePullSecrets:
        - name: registry-pull
      containers:
        - name: deploy-lab
          image: registry.example.com/team/deploy-lab:1.0.0
          ports:
            - containerPort: 80
          readinessProbe:
            httpGet:
              path: /
              port: 80`;

const service = `apiVersion: v1
kind: Service
metadata:
  name: deploy-lab
spec:
  type: ClusterIP
  selector:
    app: deploy-lab
  ports:
    - port: 80
      targetPort: 80`;

const workflowTrigger = `on:
  push:
    branches: [main]`;

const workflowBuild = String.raw`name: Build and deploy

${workflowTrigger}

permissions:
  contents: read

concurrency:
  group: deploy-lab
  cancel-in-progress: false

jobs:
  deploy:
    runs-on: [self-hosted, linux, deploy-lab]
    timeout-minutes: 15
    env:
      REGISTRY: registry.example.com
      IMAGE_PATH: team/deploy-lab
    steps:
      - uses: actions/checkout@v6
        with:
          persist-credentials: false

      - name: Build and push
        shell: bash
        env:
          REGISTRY_USER: ${'$'}{{ secrets.REGISTRY_USER }}
          REGISTRY_TOKEN: ${'$'}{{ secrets.REGISTRY_TOKEN }}
        run: |
          export DOCKER_CONFIG="$(mktemp -d "$RUNNER_TEMP/docker.XXXXXX")"
          trap 'rm -rf -- "$DOCKER_CONFIG"' EXIT
          printf '%s' "$REGISTRY_TOKEN" | docker login "$REGISTRY" \
            --username "$REGISTRY_USER" --password-stdin
          IMAGE="$REGISTRY/$IMAGE_PATH:$GITHUB_SHA"
          docker build -t "$IMAGE" .
          docker push "$IMAGE"`;

const workflowDeploy = String.raw`      - name: Deploy and verify
        shell: bash
        run: |
          IMAGE="$REGISTRY/$IMAGE_PATH:$GITHUB_SHA"
          sed -E "s|^([[:space:]]+image: ).*/deploy-lab:1[.]0[.]0$|\1$IMAGE|" k8s.yaml \
            | kubectl -n deploy-lab apply -f -
          kubectl rollout status deployment/deploy-lab -n deploy-lab --timeout=180s
          kubectl get pods -n deploy-lab -l app=deploy-lab`;

const slides = [
  {
    id: 'dockerfile',
    chapter: 'docker',
    title: '애플리케이션을 이미지로 만들기',
    headline: ['애플리케이션을', '이미지로 만들기'],
    intro: '작성한 웹 앱을 Docker 이미지에 담아 어디서든 같은 환경으로 실행할 수 있게 준비합니다.',
    points: [
      { title: '베이스 이미지 선택', body: '`FROM`에서 정적 파일을 서빙할 `nginx:alpine`을 선택합니다.' },
      { title: '애플리케이션 복사', body: '`COPY`로 만든 앱의 산출물을 Nginx가 읽는 경로에 넣습니다.' },
      { title: '컨테이너 포트 선언', body: '`EXPOSE 80`으로 컨테이너가 사용하는 포트를 기록합니다.' },
    ],
    note: { title: '실습 파일 준비', body: '프로젝트 루트에 `Dockerfile`을 두고 `public/index.html`을 만드세요. 이미 만든 정적 앱이 있다면 `public/`에 빌드 산출물을 넣습니다.' },
    snippets: [
      { label: 'Dockerfile', type: 'dockerfile', code: `FROM nginx:alpine

COPY public/ /usr/share/nginx/html/

EXPOSE 80` },
      { label: 'public/index.html', type: 'html', code: `<!doctype html>
<html lang="ko">
<meta charset="utf-8">
<title>Deploy Lab</title>
<h1>Deploy Lab</h1>
<p>배포에 성공했습니다.</p>
</html>` },
    ],
    docs: { label: 'Dockerfile 레퍼런스', url: 'https://docs.docker.com/reference/dockerfile/' },
  },
  {
    id: 'docker-build',
    chapter: 'docker',
    title: '로컬에서 빌드하고 실행하기',
    headline: ['로컬에서 빌드하고', '실행하기'],
    intro: 'Dockerfile이 있는 위치에서 이미지를 빌드하고, 컨테이너의 HTTP 응답을 확인합니다.',
    points: [
      { title: '이름과 버전 지정', body: '`-t deploy-lab:1.0.0`으로 이름과 버전을 붙입니다. 마지막 `.`은 빌드 컨텍스트입니다.' },
      { title: '호스트 포트 연결', body: '`-p 8080:80`은 로컬 8080번 포트를 컨테이너의 80번 포트에 연결합니다.' },
      { title: '응답 확인', body: '`curl` 결과에 `Deploy Lab`이 보이면 컨테이너에서 앱이 실행 중입니다.' },
    ],
    note: { title: '다음 실습으로 가져갈 것', body: '컨테이너를 중지해도 `deploy-lab:1.0.0` 이미지는 남습니다. 이후 예제는 Bash 기준입니다.' },
    snippets: [
      { label: '로컬 터미널', type: 'bash', code: `docker build -t deploy-lab:1.0.0 .
docker run --rm -d --name deploy-lab -p 8080:80 deploy-lab:1.0.0

curl -fsS --retry 10 --retry-connrefused --retry-delay 1 http://localhost:8080/
docker stop deploy-lab` },
    ],
    docs: { label: 'Docker 이미지 빌드', url: 'https://docs.docker.com/reference/cli/docker/buildx/build/' },
  },
  {
    id: 'registry-login',
    chapter: 'registry',
    title: 'Registry에 로그인하고 태그 붙이기',
    headline: ['Registry에 로그인하고', '태그 붙이기'],
    intro: '비공개 Registry에 로그인한 뒤, 업로드할 저장소의 주소를 로컬 이미지에 붙입니다.',
    points: [
      { title: '비공개 저장소 준비', body: 'Registry에서 `team/deploy-lab` 저장소를 비공개로 만들고 push 권한이 있는 토큰을 준비합니다.' },
      { title: 'Registry 호스트에 로그인', body: '`docker login`에는 호스트명만 넘깁니다. 토큰은 `--password-stdin`으로 전달합니다.' },
      { title: '전체 이미지 이름 구성', body: '`호스트/팀/이미지:태그` 형식입니다. `docker tag`는 기존 이미지에 새 이름을 붙입니다.' },
    ],
    note: { title: '예제 주소 바꾸기', body: '`registry.example.com`과 `team`을 실습용 Registry 주소와 네임스페이스로 바꿉니다. 매니페스트와 워크플로에도 같은 값을 사용하세요.' },
    snippets: [
      { label: 'Bash · 로그인과 태그', type: 'bash', code: String.raw`REGISTRY=registry.example.com
IMAGE="$REGISTRY/team/deploy-lab:1.0.0"
read -rp 'Registry 사용자: ' REGISTRY_USER
read -rsp 'Push 토큰: ' REGISTRY_TOKEN
printf '\n'

printf '%s' "$REGISTRY_TOKEN" | docker login "$REGISTRY" \
  --username "$REGISTRY_USER" --password-stdin
unset REGISTRY_TOKEN

docker tag deploy-lab:1.0.0 "$IMAGE"` },
    ],
    docs: { label: 'Docker Registry 로그인', url: 'https://docs.docker.com/reference/cli/docker/login/' },
  },
  {
    id: 'registry-push',
    chapter: 'registry',
    title: 'Registry로 push하고 확인하기',
    headline: ['Registry로 push하고', '확인하기'],
    intro: '등록한 이미지 태그를 업로드하고, Registry에서 같은 태그를 내려받을 수 있는지 확인합니다.',
    points: [
      { title: '이미지 업로드', body: '이전 장에서 설정한 `$IMAGE`를 같은 셸에서 사용해 `docker push`를 실행합니다.' },
      { title: '태그와 digest 확인', body: '저장소에 `1.0.0` 태그가 표시되고, push 출력에 `sha256:…` digest가 나타납니다.' },
      { title: '다른 환경에서 내려받기', body: '다른 호스트에 pull 권한 계정으로 로그인한 뒤 전체 이미지 이름으로 내려받아 보세요.' },
    ],
    note: { title: '업로드가 거부되는 경우', body: 'Registry 로그인 주소, 저장소 경로, 토큰의 push 권한을 순서대로 확인합니다.' },
    snippets: [
      { label: 'Bash · push와 pull', type: 'bash', code: String.raw`docker push "$IMAGE"
docker pull "$IMAGE"

docker image inspect "$IMAGE" \
  --format '{{json .RepoDigests}}'` },
    ],
    docs: { label: 'Docker 이미지 업로드', url: 'https://docs.docker.com/reference/cli/docker/image/push/' },
  },
  {
    id: 'k8s-yaml',
    chapter: 'kubernetes',
    title: 'k8s.yaml로 리소스 정의하기',
    headline: ['k8s.yaml로', '리소스 정의하기'],
    intro: 'Deployment로 원하는 Pod 상태를 선언하고, Service로 Pod에 접근하는 일관된 주소를 만듭니다.',
    points: [
      { title: 'Deployment로 Pod 관리', body: '`replicas: 2`는 Pod 두 개를 유지합니다. `image`에는 Registry에 올린 전체 주소를 씁니다.' },
      { title: '라벨로 Service 연결', body: 'Deployment의 `matchLabels`와 Service의 `selector`가 Pod의 `app: deploy-lab`과 일치해야 합니다.' },
      { title: '실행 준비 상태 확인', body: '`readinessProbe`가 `/`의 HTTP 응답을 검사합니다. `imagePullSecrets`는 이미지 다운로드에 사용합니다.' },
    ],
    note: { title: '한 파일로 저장', body: '`전체 k8s.yaml` 탭에서 두 리소스가 `---`로 연결된 파일을 복사한 뒤 Registry 주소를 바꿉니다.' },
    snippets: [
      { label: 'Deployment', type: 'yaml', code: deployment },
      { label: 'Service', type: 'yaml', code: service },
      { label: '전체 k8s.yaml', type: 'yaml', code: [deployment, service].join('\n---\n') },
    ],
    docs: { label: 'Kubernetes Deployment', url: 'https://kubernetes.io/docs/concepts/workloads/controllers/deployment/' },
  },
  {
    id: 'k8s-apply',
    chapter: 'kubernetes',
    title: '비공개 이미지로 수동 배포하기',
    headline: ['비공개 이미지로', '수동 배포하기'],
    intro: '클러스터가 비공개 이미지를 가져올 수 있도록 인증을 설정하고, 배포와 HTTP 응답을 확인합니다.',
    points: [
      { title: '대상 클러스터 확인', body: '`kubectl config current-context`로 올바른 클러스터인지 확인하고 `deploy-lab` 네임스페이스를 준비합니다.' },
      { title: '같은 네임스페이스에 Secret 생성', body: '읽기 전용 토큰으로 `registry-pull`을 만듭니다. 이름은 YAML의 `imagePullSecrets`와 맞춥니다.' },
      { title: '적용한 뒤 접속 확인', body: '롤아웃이 완료되면 Service의 80번 포트를 로컬 8080에 연결하고, 다른 터미널에서 `curl`을 실행합니다.' },
    ],
    note: { title: 'ImagePullBackOff 진단', body: '`kubectl -n deploy-lab describe pod <Pod 이름>`에서 이벤트를 보고 이미지 주소, Secret, 노드의 Registry 접근을 확인합니다.' },
    snippets: [
      { label: 'Secret 생성', type: 'bash', code: String.raw`REGISTRY=registry.example.com
kubectl config current-context
kubectl create namespace deploy-lab --dry-run=client -o yaml \
  | kubectl apply -f -

read -rp 'Registry 사용자: ' REGISTRY_USER
read -rsp 'Pull 토큰: ' REGISTRY_PULL_TOKEN
printf '\n'

kubectl -n deploy-lab create secret docker-registry registry-pull \
  --docker-server="$REGISTRY" --docker-username="$REGISTRY_USER" \
  --docker-password="$REGISTRY_PULL_TOKEN" --dry-run=client -o yaml \
  | kubectl -n deploy-lab apply -f -
unset REGISTRY_PULL_TOKEN` },
      { label: '적용과 접속', type: 'bash', code: `kubectl -n deploy-lab apply -f k8s.yaml
kubectl -n deploy-lab rollout status deployment/deploy-lab --timeout=180s
kubectl -n deploy-lab get pods,svc
kubectl -n deploy-lab port-forward svc/deploy-lab 8080:80` },
      { label: '응답 확인', type: 'bash', code: `# 포트 포워딩이 실행 중일 때 다른 터미널에서
curl -fsS http://localhost:8080/` },
    ],
    docs: { label: '비공개 이미지 가져오기', url: 'https://kubernetes.io/docs/tasks/configure-pod-container/pull-image-private-registry/' },
  },
  {
    id: 'runner-register',
    chapter: 'runner',
    title: 'GitHub에 Runner 등록하기',
    headline: ['GitHub에', 'Runner 등록하기'],
    intro: 'GitHub Actions 작업을 실행할 전용 Linux 호스트를 비공개 GitHub 저장소에 연결합니다.',
    points: [
      { title: 'GitHub에서 Runner 추가', body: '저장소의 `Settings → Actions → Runners → New self-hosted runner`에서 Linux와 호스트 아키텍처를 선택합니다.' },
      { title: '다운로드하고 구성', body: 'GitHub 화면의 다운로드 명령을 Runner에서 실행합니다. 화면의 구성 명령에 `--labels deploy-lab`을 붙입니다.' },
      { title: '작업 수신 확인', body: '`./run.sh`로 시작하고 Runners 목록에서 `Idle` 상태인지 확인합니다. 서비스 전환 전에는 `Ctrl+C`로 종료합니다.' },
    ],
    note: { title: '등록 토큰 다루기', body: 'GitHub에서 표시한 단기 토큰을 사용합니다. 토큰과 Runner 호스트는 신뢰할 수 있는 사용자와 워크플로에만 노출합니다.' },
    snippets: [
      { label: 'Linux · actions-runner', type: 'bash', code: String.raw`# GitHub 화면의 다운로드 명령을 먼저 실행합니다.
read -rp 'GitHub 저장소 URL: ' REPO_URL
read -rsp 'Runner 등록 토큰: ' RUNNER_TOKEN
printf '\n'

./config.sh --url "$REPO_URL" --token "$RUNNER_TOKEN" \
  --labels deploy-lab
unset RUNNER_TOKEN
./run.sh` },
    ],
    docs: { label: 'Self-hosted Runner 추가', url: 'https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/add-runners' },
  },
  {
    id: 'runner-service',
    chapter: 'runner',
    title: 'Runner 서비스와 배포 권한 확인하기',
    headline: ['Runner 서비스와', '배포 권한 확인하기'],
    intro: 'Runner를 서비스로 실행하고, 서비스 계정에서 Docker와 Kubernetes에 접근하는지 점검합니다.',
    points: [
      { title: '서비스로 상시 실행', body: 'systemd가 있는 Linux에서 `svc.sh`를 사용합니다. 설치 시 실제 서비스 계정 이름을 지정합니다.' },
      { title: 'Runner 계정에서 확인', body: '계정에서 `docker info`가 동작해야 합니다. 대상 클러스터를 가리키는 kubeconfig를 준비하고 컨텍스트를 확인합니다.' },
      { title: '배포 권한과 라벨 연결', body: '`deploy-lab` 네임스페이스에 필요한 Deployment·Service 적용 및 Pod 조회 권한을 부여합니다. 작업의 `runs-on` 라벨을 Runner와 맞춥니다.' },
    ],
    note: { title: '연결과 아키텍처', body: 'Runner는 GitHub, Registry, Kubernetes API에 접근해야 합니다. Kubernetes 노드도 Registry에 접근할 수 있어야 하며, 이 실습은 Runner와 노드의 CPU 아키텍처가 같다고 가정합니다.' },
    snippets: [
      { label: '서비스 시작', type: 'bash', code: `# 자신의 Runner 서비스 계정으로 교체합니다.
sudo ./svc.sh install runner-user
sudo ./svc.sh start
sudo ./svc.sh status` },
      { label: '계정 점검', type: 'bash', code: `# Runner 서비스 계정의 셸에서 실행합니다.
docker info
kubectl config current-context
kubectl auth can-i create deployments.apps -n deploy-lab
kubectl auth can-i patch deployments.apps -n deploy-lab
kubectl auth can-i create services -n deploy-lab
kubectl auth can-i patch services -n deploy-lab
kubectl auth can-i watch deployments.apps -n deploy-lab
kubectl auth can-i list pods -n deploy-lab` },
    ],
    docs: { label: 'Runner 서비스 설정', url: 'https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/configure-the-application' },
  },
  {
    id: 'actions-build',
    chapter: 'actions',
    title: 'GitHub Actions로 이미지 빌드하기',
    headline: ['GitHub Actions로', '이미지 빌드하기'],
    intro: 'main 브랜치가 업데이트되면 Runner가 이미지를 빌드하고, 커밋 SHA를 태그로 붙여 Registry에 올립니다.',
    points: [
      { title: '저장소에 실습 파일 배치', body: '`Dockerfile`, `public/`, `k8s.yaml`을 저장소에 두고 `.github/workflows/deploy.yml`을 만듭니다.' },
      { title: 'GitHub Actions Secrets 등록', body: '`Settings → Secrets and variables → Actions`에 `REGISTRY_USER`와 push 권한의 `REGISTRY_TOKEN`을 등록합니다.' },
      { title: 'main의 커밋으로 이미지 빌드', body: '`push` 이벤트의 브랜치 조건을 `main`으로 지정합니다. `GITHUB_SHA`로 반영된 커밋과 이미지 태그를 연결합니다.' },
    ],
    note: { title: '워크플로 완성', body: '다음 장의 `전체 deploy.yml`을 복사하면 빌드와 배포 단계가 모두 들어갑니다. `REGISTRY`와 `IMAGE_PATH`를 실제 값으로 바꾸세요.' },
    snippets: [
      { label: 'deploy.yml · 빌드 단계', type: 'yaml', code: workflowBuild },
    ],
    docs: { label: 'GitHub Actions Secrets', url: 'https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets' },
  },
  {
    id: 'actions-deploy',
    chapter: 'actions',
    title: 'Kubernetes에 자동 배포하기',
    headline: ['Kubernetes에', '자동 배포하기'],
    intro: '방금 push한 이미지로 매니페스트를 렌더링해 적용하고, 새 Pod가 준비될 때까지 확인합니다.',
    points: [
      { title: '같은 이미지 태그 사용', body: '`k8s.yaml`의 `deploy-lab:1.0.0` 이미지 줄을 커밋 SHA 태그로 바꿔 `kubectl apply`에 넘깁니다.' },
      { title: 'Actions 로그에서 결과 확인', body: '`kubectl rollout status`가 성공하고 Pod가 준비되는지 확인합니다. Registry에는 같은 SHA 태그가 있어야 합니다.' },
      { title: '배포가 실패하면 롤백', body: '이전 Deployment 리비전이 있다면 `kubectl rollout undo`로 되돌린 뒤 실패 원인을 수정하고 다시 배포합니다.' },
    ],
    note: { title: '자동 배포의 선행 조건', body: '수동 실습에서 만든 네임스페이스와 pull Secret이 필요합니다. Runner는 준비된 kubeconfig를 사용하며, `main`에 푸시하면 배포가 시작됩니다.' },
    snippets: [
      { label: 'deploy.yml · 배포 단계', type: 'yaml', code: workflowDeploy },
      { label: '전체 deploy.yml', type: 'yaml', code: [workflowBuild, workflowDeploy].join('\n\n') },
      { label: '롤백', type: 'bash', code: `kubectl -n deploy-lab rollout history deployment/deploy-lab
kubectl -n deploy-lab rollout undo deployment/deploy-lab
kubectl -n deploy-lab rollout status deployment/deploy-lab --timeout=180s` },
    ],
    walkthrough: {
      title: 'GitHub Actions에서 배포 결과 확인하기',
      summary: 'GitHub Docs 화면은 실행 목록, 작업 상세, 단계 로그의 위치를 보여 줍니다. 강의에 나온 이름으로 실행 기록을 찾으세요.',
      shots: [
        {
          title: '병합으로 시작된 실행 열기',
          path: 'assets/github/runs.png',
          alt: 'GitHub Actions 실행 목록. 왼쪽에 워크플로, 오른쪽 실행 행에 상태, 브랜치, 커밋이 표시되어 있다.',
          caption: '`Actions`에서 `Build and deploy`를 선택합니다. `main` 브랜치에 방금 반영된 커밋과 같은 SHA가 표시된 실행을 엽니다.',
          source: githubScreenSources.actions,
        },
        {
          title: 'deploy 작업 상태 확인',
          path: 'assets/github/job.png',
          alt: 'GitHub Actions 실행 요약. 상단에 push 이벤트와 Success 상태가 있고 왼쪽 작업 목록의 예제 작업이 강조되어 있다.',
          caption: '실행 요약에서 `push`로 시작된 기록인지 확인하고, `Jobs`에서 `deploy`를 선택합니다. 대기 중이면 Runner가 온라인이고 `deploy-lab` 라벨이 있는지 봅니다.',
          source: githubScreenSources.actions,
        },
        {
          title: '이미지 업로드와 롤아웃 확인',
          path: 'assets/github/logs.png',
          alt: 'GitHub Actions 작업 로그. 각 실행 단계를 클릭해 세부 출력 내용을 볼 수 있다.',
          caption: '`Build and push`와 `Deploy and verify`를 펼칩니다. 이미지에 실행 커밋 SHA가 붙었는지, 롤아웃이 완료됐는지, 새 Pod가 준비됐는지 확인합니다.',
          source: githubScreenSources.actions,
        },
      ],
      result: { title: '배포 성공 로그', body: '`Deploy and verify` 로그에서 `deployment "deploy-lab" successfully rolled out`를 찾고, 이어지는 Pod 목록에서 `READY`가 `1/1`인지 확인합니다.' },
    },
    docs: { label: 'Kubernetes 롤아웃과 롤백', url: 'https://kubernetes.io/docs/concepts/workloads/controllers/deployment/#rolling-back-a-deployment' },
  },
  {
    id: 'pr-merge',
    chapter: 'pull-request',
    title: 'GitHub에서 PR을 main에 병합하기',
    headline: ['GitHub에서 PR을', 'main에 병합하기'],
    intro: '작업 브랜치로 PR을 열고, 리뷰와 검사를 마친 뒤 main에 병합해 Kubernetes 자동 배포를 시작합니다.',
    points: [
      { title: '작업 브랜치 올리기', body: '최신 `main`에서 작업 브랜치를 만듭니다. 예제 앱의 `public/index.html`을 수정하고, 변경 사항을 커밋해 GitHub에 올립니다.' },
      { title: 'PR 만들고 리뷰 요청하기', body: '`Pull requests → New pull request`에서 `base: main`과 작업 브랜치인 `compare`를 선택합니다. 변경 이유와 테스트 결과를 적고 리뷰를 요청합니다.' },
      { title: '필수 검사 통과 후 병합하기', body: '`Files changed`에서 변경 범위를 확인합니다. 저장소가 요구하는 리뷰와 `Checks`가 완료되면 허용된 병합 방식을 선택하고 확인 버튼을 누릅니다.' },
      { title: '병합 커밋으로 배포 추적하기', body: 'PR이 `Merged` 상태가 되면 `main`에 반영된 커밋의 SHA를 확인합니다. `Build and deploy`는 `main` 업데이트를 감지해 그 SHA로 이미지를 태그하고 배포합니다.' },
    ],
    note: { title: '병합 버튼이 비활성화되어 있다면', body: 'PR 하단의 차단 사유를 확인하세요. 초안은 `Ready for review`로 전환하고, 실패한 검사는 `Details`에서 로그를 확인합니다. 필요한 승인이나 충돌 해결이 끝나면 병합할 수 있습니다.' },
    snippets: [
      { label: '작업 브랜치 올리기', type: 'bash', code: `git switch main
git pull --ff-only origin main
git switch -c feature/update-homepage

# public/index.html을 수정하고 변경 내용을 확인합니다.
git diff -- public/index.html
git add public/index.html
git commit -m "Update Deploy Lab homepage"
git push -u origin feature/update-homepage` },
      { label: 'main 배포 트리거', type: 'yaml', code: workflowTrigger },
    ],
    walkthrough: {
      title: 'GitHub 화면으로 병합 절차 따라가기',
      summary: 'GitHub Docs의 PR 화면에서 병합 대상과 병합 방식이 어디에 표시되는지 확인합니다.',
      shots: [
        {
          title: 'base와 compare 확인하기',
          path: 'assets/github/branch.png',
          alt: 'GitHub의 Open a pull request 화면에 base: main과 compare: my-patch-1이 표시되어 있다.',
          caption: '`base`는 변경을 받을 `main`이고, `compare`는 변경이 들어 있는 브랜치입니다. 이번 예제에서는 `feature/update-homepage`를 선택하고, 변경 목록을 확인한 뒤 `Create pull request`를 누릅니다.',
          source: githubScreenSources.branch,
        },
        {
          title: '병합 방식 선택하기',
          path: 'assets/github/merge.png',
          alt: 'GitHub의 Merge pull request 버튼과 merge commit, squash, rebase 병합 옵션.',
          caption: '`Merge pull request`는 작업 커밋을 유지하며 병합 커밋을 만듭니다. `Squash and merge`는 변경을 한 커밋으로 합치고, `Rebase and merge`는 작업 커밋을 `main` 뒤에 다시 적용합니다. 저장소에서 허용하는 방식을 선택해 병합을 확정합니다.',
          source: githubScreenSources.merge,
        },
      ],
      result: {
        title: '병합 후 Actions 실행 확인',
        body: '원본 작업 브랜치의 SHA는 병합 방식에 따라 `main`에 반영된 SHA와 달라질 수 있습니다. `Actions → Build and deploy`에서 `main`의 해당 커밋으로 실행된 기록을 열고, `Deploy and verify` 로그에서 Kubernetes 롤아웃이 완료됐는지 확인합니다.',
        link: { page: 'actions-deploy', label: '10페이지 · 배포 로그 확인하기' },
      },
    },
    docs: { label: 'GitHub PR 병합 문서', url: githubScreenSources.merge },
  },
];
