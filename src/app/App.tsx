import React, {useState, useEffect} from 'react';
import {Box, Text, useApp, useInput, useStdout} from 'ink';

export const Counter = () => {
	const [counter, setCounter] = useState(0);

	useEffect(() => {
		const timer = setInterval(() => {
			setCounter(previousCounter => previousCounter + 1);
		}, 100);

		return () => {
			clearInterval(timer);
		};
	}, []);

	return <Text color="green">{counter} tests passed</Text>;
};

export function Robot() {
	const {exit} = useApp();
	const {stdout} = useStdout();
	const [x, setX] = React.useState(1);
	const [y, setY] = React.useState(1);

	const cols = stdout.columns ?? 80;
	const rows = stdout.rows ?? 24;

	useInput((input, key) => {
		if (input === 'q') {
			exit();
		}

		if (key.leftArrow) {
			setX(Math.max(1, x - 1));
		}

		if (key.rightArrow) {
			setX(Math.min(cols - 3, x + 1));
		}

		if (key.upArrow) {
			setY(Math.max(1, y - 1));
		}

		if (key.downArrow) {
			setY(Math.min(rows - 3, y + 1));
		}
	});

	return (
		<Box flexDirection="column" width={cols} height={rows}>
			<Box paddingLeft={x} paddingTop={y}>
				<Text>^_^</Text>
			</Box>
		</Box>
	);
}
