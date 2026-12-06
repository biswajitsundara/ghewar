import { useEffect, useRef, useState } from "react";

interface fetchProps {
  url: string;
  options?: RequestInit;
  endpoint: string;
  dataKey?: string;
}

export interface fetchResult<T> {
  data: T[];
  error: string;
  isLoading: boolean;
}

const useFetch = <T extends {}>({
  url,
  endpoint,
  dataKey,
  options = {},
}: fetchProps) => {
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [data, setData] = useState<T[]>([]);

  // Keep the latest options without refetching every render when callers
  // pass an inline object.
  const optionsRef = useRef<RequestInit>(options);
  optionsRef.current = options;

  useEffect(() => {
    const controller = new AbortController();

    const fetchData = async () => {
      setIsLoading(true);
      setError("");

      try {
        const response = await fetch(`${url}/${endpoint}`, {
          ...optionsRef.current,
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(
            `Request failed with status ${response.status}${
              response.statusText ? ` ${response.statusText}` : ""
            }`
          );
        }

        const responseFromAPI = await response.json();
        const responseData = (
          dataKey ? responseFromAPI[dataKey] : responseFromAPI
        ) as T[];

        if (!controller.signal.aborted) setData(responseData);
      } catch (e: unknown) {
        if (controller.signal.aborted) return;
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    };

    fetchData();

    return () => controller.abort();
  }, [url, endpoint, dataKey]);

  const result: fetchResult<T> = { data, error, isLoading };
  return result;
};

export default useFetch;
