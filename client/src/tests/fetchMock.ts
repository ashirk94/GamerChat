import createFetchMock from "vitest-fetch-mock";

// One shared fetch mock; setupTests.ts turns it on for every test file.
const fetchMock = createFetchMock(vi);
export default fetchMock;
